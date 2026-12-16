import type { D1LikeDatabase } from './d1-spike.ts'
import {
  addDays,
  assignOccurrences,
  computeWeekStats,
  generateDueDates,
  isValidLocalDate,
  mondayOfWeek,
  todayInZone,
  type BreakRange,
  type ChoreScheduleSpec
} from './scheduling.ts'

interface MemberContext {
  userId: string
  role: string
  timeZone: string
}

export async function getActiveMemberContext(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string
): Promise<MemberContext | null> {
  return db
    .prepare(
      `SELECT m.user_id AS userId, m.role, h.time_zone AS timeZone
       FROM household_memberships m
       JOIN households h ON h.id = m.household_id AND h.state = 'active'
       JOIN app_users u ON u.id = m.user_id AND u.state = 'active'
       WHERE m.household_id = ? AND m.user_id = ? AND m.ended_at IS NULL`
    )
    .bind(householdId, actorId)
    .first<MemberContext>()
}

async function loadActiveBreaks(db: D1LikeDatabase, householdId: string): Promise<BreakRange[]> {
  const { results } = await db
    .prepare(
      `SELECT user_id AS userId, start_date AS startDate, end_date AS endDate
       FROM member_breaks WHERE household_id = ? AND ended_at IS NULL`
    )
    .bind(householdId)
    .all<BreakRange>()
  return results
}

async function loadActiveMemberIds(db: D1LikeDatabase, householdId: string): Promise<Set<string>> {
  const { results } = await db
    .prepare('SELECT user_id AS userId FROM household_memberships WHERE household_id = ? AND ended_at IS NULL')
    .bind(householdId)
    .all<{ userId: string }>()
  return new Set(results.map((r) => r.userId))
}

function parseScheduleSpec(input: Record<string, unknown>, defaultAnchor: string): ChoreScheduleSpec | null {
  const scheduleKind = input.scheduleKind
  if (scheduleKind !== 'weekly' && scheduleKind !== 'fortnightly' && scheduleKind !== 'monthly' && scheduleKind !== 'custom') {
    return null
  }
  const unit = input.unit === 'day' || input.unit === 'week' || input.unit === 'month'
    ? input.unit
    : scheduleKind === 'monthly' ? 'month' : 'week'
  const intervalCount = typeof input.intervalCount === 'number' && Number.isInteger(input.intervalCount)
    ? input.intervalCount
    : scheduleKind === 'fortnightly' ? 2 : 1
  if (intervalCount < 1 || intervalCount > 365) return null
  const anchorDate = typeof input.anchorDate === 'string' && isValidLocalDate(input.anchorDate)
    ? input.anchorDate
    : defaultAnchor
  const weekday = typeof input.weekday === 'number' && Number.isInteger(input.weekday) && input.weekday >= 1 && input.weekday <= 7
    ? input.weekday
    : null
  const dayOfMonth = typeof input.dayOfMonth === 'number' && Number.isInteger(input.dayOfMonth) && input.dayOfMonth >= 1 && input.dayOfMonth <= 31
    ? input.dayOfMonth
    : null
  const lastDay = Boolean(input.lastDay)
  return { scheduleKind, intervalCount, unit, weekday, dayOfMonth, lastDay, anchorDate }
}

/** Return Week view: grouped open/completed jobs, carried overdue jobs, swaps, and progress. */
export async function getWeekView(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  weekStartInput: string | undefined,
  nowSeconds: number
): Promise<{ status: 'ok'; data: Record<string, unknown> } | { status: 'forbidden' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'forbidden' }
  const today = todayInZone(nowSeconds, ctx.timeZone)
  const weekStart = weekStartInput && isValidLocalDate(weekStartInput) ? mondayOfWeek(weekStartInput) : mondayOfWeek(today)
  const weekEnd = addDays(weekStart, 6)

  const { results: weekJobs } = await db
    .prepare(
      `SELECT id, kind, chore_id AS choreId, title, due_local AS dueLocal, time_zone AS timeZone,
              original_user_id AS originalUserId, effective_user_id AS effectiveUserId,
              status, locked_at AS lockedAt, completed_by AS completedBy, completed_at AS completedAt, version
       FROM jobs
       WHERE household_id = ? AND status <> 'cancelled' AND due_local >= ? AND due_local <= ?
       ORDER BY due_local ASC, created_at ASC, id ASC LIMIT 700`
    )
    .bind(householdId, weekStart, weekEnd)
    .all<Record<string, unknown>>()

  const { results: overdueJobs } = await db
    .prepare(
      `SELECT id, kind, chore_id AS choreId, title, due_local AS dueLocal, time_zone AS timeZone,
              original_user_id AS originalUserId, effective_user_id AS effectiveUserId,
              status, locked_at AS lockedAt, version
       FROM jobs
       WHERE household_id = ? AND status = 'open' AND due_local < ?
       ORDER BY due_local ASC, id ASC LIMIT 200`
    )
    .bind(householdId, weekStart)
    .all<Record<string, unknown>>()

  const { results: pendingSwaps } = await db
    .prepare(
      `SELECT s.id, s.job_id AS jobId, j.title AS jobTitle, j.due_local AS dueLocal,
              s.requester_user_id AS requesterUserId, s.recipient_user_id AS recipientUserId,
              s.job_version AS jobVersion, s.created_at AS createdAt
       FROM job_swaps s
       JOIN jobs j ON j.id = s.job_id AND j.household_id = s.household_id
       WHERE s.household_id = ? AND s.state = 'pending'
       ORDER BY s.created_at DESC LIMIT 100`
    )
    .bind(householdId)
    .all<Record<string, unknown>>()

  const { results: members } = await db
    .prepare(
      `SELECT user_id AS userId, role FROM household_memberships
       WHERE household_id = ? AND ended_at IS NULL ORDER BY joined_at, id`
    )
    .bind(householdId)
    .all<{ userId: string; role: string }>()

  let pendingJoinRequests = 0
  if (ctx.role === 'owner' || ctx.role === 'admin') {
    const row = await db
      .prepare("SELECT count(*) AS n FROM household_join_requests WHERE household_id = ? AND state = 'pending'")
      .bind(householdId)
      .first<{ n: number }>()
    pendingJoinRequests = row?.n ?? 0
  }

  const stats = computeWeekStats(weekJobs as Array<{ status: string }>)
  const myJobs = weekJobs.filter((j) => j.effectiveUserId === actorId)
  const myDone = myJobs.filter((j) => j.status === 'completed').length

  return {
    status: 'ok',
    data: {
      weekStart,
      weekEnd,
      today,
      timeZone: ctx.timeZone,
      houseDone: stats.done,
      houseTotal: stats.total,
      scoreLabel: stats.label,
      myDone,
      myTotal: myJobs.length,
      weekJobs,
      overdueJobs,
      pendingSwaps,
      members,
      pendingJoinRequests
    }
  }
}

/** Return Calendar view: month jobs and earliest upcoming unfinished job for caller. */
export async function getCalendarView(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  monthInput: string | undefined,
  nowSeconds: number
): Promise<{ status: 'ok'; data: Record<string, unknown> } | { status: 'forbidden' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'forbidden' }
  const today = todayInZone(nowSeconds, ctx.timeZone)
  const month = monthInput && /^\d{4}-\d{2}$/.test(monthInput) ? monthInput : today.slice(0, 7)
  const monthStart = `${month}-01`
  const monthEnd = `${month}-31`

  const { results: jobs } = await db
    .prepare(
      `SELECT id, kind, chore_id AS choreId, title, due_local AS dueLocal,
              effective_user_id AS effectiveUserId, status, completed_by AS completedBy, version
       FROM jobs
       WHERE household_id = ? AND status <> 'cancelled' AND due_local >= ? AND due_local <= ?
       ORDER BY due_local ASC, created_at ASC, id ASC LIMIT 1000`
    )
    .bind(householdId, monthStart, monthEnd)
    .all<Record<string, unknown>>()

  const nextUp = await db
    .prepare(
      `SELECT id, kind, title, due_local AS dueLocal, status, version
       FROM jobs
       WHERE household_id = ? AND effective_user_id = ? AND status = 'open' AND due_local >= ?
       ORDER BY due_local ASC, id ASC LIMIT 1`
    )
    .bind(householdId, actorId, today)
    .first<Record<string, unknown>>()

  return {
    status: 'ok',
    data: {
      month,
      today,
      timeZone: ctx.timeZone,
      jobs,
      nextUp: nextUp ? [nextUp] : []
    }
  }
}

/** List active recurring chores and active breaks for a household. */
export async function listChores(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string
): Promise<{ status: 'ok'; chores: Array<Record<string, unknown>>; breaks: Array<Record<string, unknown>> } | { status: 'forbidden' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'forbidden' }

  const { results: chores } = await db
    .prepare(
      `SELECT id, title, schedule_kind AS scheduleKind, interval_count AS intervalCount, unit,
              weekday, day_of_month AS dayOfMonth, last_day AS lastDay, anchor_date AS anchorDate,
              time_zone AS timeZone, roster_json AS rosterJson, excluded_json AS excludedJson,
              next_turn_index AS nextTurnIndex, version
       FROM chores
       WHERE household_id = ? AND archived_at IS NULL
       ORDER BY created_at ASC, id ASC LIMIT 100`
    )
    .bind(householdId)
    .all<Record<string, unknown>>()

  const { results: breaks } = await db
    .prepare(
      `SELECT id, user_id AS userId, start_date AS startDate, end_date AS endDate
       FROM member_breaks
       WHERE household_id = ? AND ended_at IS NULL
       ORDER BY start_date ASC LIMIT 100`
    )
    .bind(householdId)
    .all<Record<string, unknown>>()

  return {
    status: 'ok',
    chores: chores.map((c) => ({
      ...c,
      lastDay: Boolean(c.lastDay),
      roster: JSON.parse(String(c.rosterJson || '[]')),
      excluded: JSON.parse(String(c.excludedJson || '[]'))
    })),
    breaks
  }
}

/** Create a recurring chore and materialize 90 days of occurrences atomically. */
export async function createChore(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  input: Record<string, unknown>,
  nowSeconds: number
): Promise<{ status: 'ok'; choreId: string } | { status: 'invalid' | 'forbidden' | 'limit' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'forbidden' }
  const title = typeof input.title === 'string' ? input.title.trim() : ''
  if (!title || title.length > 120) return { status: 'invalid' }

  const countRow = await db
    .prepare('SELECT count(*) AS n FROM chores WHERE household_id = ? AND archived_at IS NULL')
    .bind(householdId)
    .first<{ n: number }>()
  if ((countRow?.n ?? 0) >= 100) return { status: 'limit' }

  const today = todayInZone(nowSeconds, ctx.timeZone)
  const spec = parseScheduleSpec(input, today)
  if (!spec) return { status: 'invalid' }

  const activeIds = await loadActiveMemberIds(db, householdId)
  const rawRoster = Array.isArray(input.roster) ? input.roster.filter((x): x is string => typeof x === 'string') : Array.from(activeIds)
  const roster = Array.from(new Set(rawRoster)).filter((id) => activeIds.has(id))
  if (roster.length === 0) return { status: 'invalid' }

  const rawExcluded = Array.isArray(input.excluded) ? input.excluded.filter((x): x is string => typeof x === 'string') : []
  const excludedSet = new Set(rawExcluded.filter((id) => activeIds.has(id)))
  const breaks = await loadActiveBreaks(db, householdId)

  const horizon = addDays(today > spec.anchorDate ? today : spec.anchorDate, 90)
  const dueDates = generateDueDates(spec, spec.anchorDate, horizon)
  const plan = assignOccurrences({
    dueDates,
    roster,
    activeUserIds: activeIds,
    excludedUserIds: excludedSet,
    breaks,
    nextTurnIndex: 0
  })

  const choreId = `chore_${crypto.randomUUID()}`
  const statements = [
    db
      .prepare(
        `INSERT INTO chores (id, household_id, title, schedule_kind, interval_count, unit, weekday, day_of_month, last_day, anchor_date, time_zone, roster_json, excluded_json, next_turn_index, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        choreId,
        householdId,
        title,
        spec.scheduleKind,
        spec.intervalCount,
        spec.unit,
        spec.weekday ?? null,
        spec.dayOfMonth ?? null,
        spec.lastDay ? 1 : 0,
        spec.anchorDate,
        ctx.timeZone,
        JSON.stringify(roster),
        JSON.stringify(Array.from(excludedSet)),
        plan.nextTurnIndex,
        actorId,
        nowSeconds
      )
  ]

  for (const item of plan.assignments) {
    const jobId = `job_${crypto.randomUUID()}`
    statements.push(
      db
        .prepare(
          `INSERT INTO jobs (id, household_id, kind, chore_id, title, due_local, time_zone, original_user_id, effective_user_id, status, created_by, created_at)
           VALUES (?, ?, 'chore', ?, ?, ?, ?, ?, ?, 'open', ?, ?)`
        )
        .bind(jobId, householdId, choreId, title, item.dueLocal, ctx.timeZone, item.userId, item.userId, actorId, nowSeconds)
    )
  }

  statements.push(
    db
      .prepare(
        `INSERT INTO activity_events (id, household_id, event_type, actor_user_id, summary, source_id, created_at)
         VALUES (?, ?, 'chore.created', ?, ?, ?, ?) ON CONFLICT DO NOTHING`
      )
      .bind(`evt_${crypto.randomUUID()}`, householdId, actorId, `Added chore: ${title}`, choreId, nowSeconds)
  )

  await db.batch(statements)
  return { status: 'ok', choreId }
}

/** Update a chore's title, schedule, roster, or exclusions while keeping locked/completed history intact. */
export async function updateChore(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  input: Record<string, unknown>,
  nowSeconds: number
): Promise<{ status: 'ok' } | { status: 'invalid' | 'conflict' | 'forbidden' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'forbidden' }
  const choreId = typeof input.choreId === 'string' ? input.choreId : ''
  const expectedVersion = typeof input.expectedVersion === 'number' ? input.expectedVersion : 0
  if (!choreId || !Number.isInteger(expectedVersion) || expectedVersion < 1) return { status: 'invalid' }

  const current = await db
    .prepare('SELECT * FROM chores WHERE id = ? AND household_id = ? AND archived_at IS NULL')
    .bind(choreId, householdId)
    .first<Record<string, unknown>>()
  if (!current) return { status: 'invalid' }
  if (current.version !== expectedVersion) return { status: 'conflict' }

  const title = typeof input.title === 'string' ? input.title.trim() : String(current.title)
  if (!title || title.length > 120) return { status: 'invalid' }

  const today = todayInZone(nowSeconds, ctx.timeZone)
  const spec = parseScheduleSpec(
    {
      scheduleKind: input.scheduleKind ?? current.schedule_kind,
      intervalCount: input.intervalCount ?? current.interval_count,
      unit: input.unit ?? current.unit,
      weekday: input.weekday !== undefined ? input.weekday : current.weekday,
      dayOfMonth: input.dayOfMonth !== undefined ? input.dayOfMonth : current.day_of_month,
      lastDay: input.lastDay !== undefined ? input.lastDay : Boolean(current.last_day),
      anchorDate: input.anchorDate ?? current.anchor_date
    },
    String(current.anchor_date)
  )
  if (!spec) return { status: 'invalid' }

  const activeIds = await loadActiveMemberIds(db, householdId)
  const fallbackRoster = JSON.parse(String(current.roster_json || '[]')) as string[]
  const rawRoster = Array.isArray(input.roster) ? input.roster.filter((x): x is string => typeof x === 'string') : fallbackRoster
  const roster = Array.from(new Set(rawRoster)).filter((id) => activeIds.has(id))
  if (roster.length === 0) return { status: 'invalid' }

  const fallbackExcluded = JSON.parse(String(current.excluded_json || '[]')) as string[]
  const rawExcluded = Array.isArray(input.excluded) ? input.excluded.filter((x): x is string => typeof x === 'string') : fallbackExcluded
  const excludedSet = new Set(rawExcluded.filter((id) => activeIds.has(id)))
  const breaks = await loadActiveBreaks(db, householdId)

  const horizon = addDays(today, 90)
  const { results: lockedRows } = await db
    .prepare(
      `SELECT due_local AS dueLocal FROM jobs
       WHERE household_id = ? AND chore_id = ? AND status <> 'cancelled'
         AND (due_local < ? OR status = 'completed' OR locked_at IS NOT NULL)`
    )
    .bind(householdId, choreId, today)
    .all<{ dueLocal: string }>()
  const lockedDates = new Set(lockedRows.map((r) => r.dueLocal))

  const dueDates = generateDueDates(spec, today, horizon).filter((d) => !lockedDates.has(d))
  const plan = assignOccurrences({
    dueDates,
    roster,
    activeUserIds: activeIds,
    excludedUserIds: excludedSet,
    breaks,
    nextTurnIndex: Number(current.next_turn_index || 0)
  })

  const statements = [
    db
      .prepare(
        `UPDATE job_swaps SET state = 'invalidated', resolved_at = ?
         WHERE household_id = ? AND state = 'pending'
           AND job_id IN (SELECT id FROM jobs WHERE household_id = ? AND chore_id = ? AND status = 'open' AND locked_at IS NULL AND due_local >= ?)`
      )
      .bind(nowSeconds, householdId, householdId, choreId, today),
    db
      .prepare(
        `UPDATE jobs SET status = 'cancelled', version = version + 1
         WHERE household_id = ? AND chore_id = ? AND status = 'open' AND locked_at IS NULL AND due_local >= ?`
      )
      .bind(householdId, choreId, today),
    db
      .prepare(
        `UPDATE chores
         SET title = ?, schedule_kind = ?, interval_count = ?, unit = ?, weekday = ?, day_of_month = ?,
             last_day = ?, anchor_date = ?, roster_json = ?, excluded_json = ?, next_turn_index = ?, version = version + 1
         WHERE id = ? AND household_id = ? AND version = ?`
      )
      .bind(
        title,
        spec.scheduleKind,
        spec.intervalCount,
        spec.unit,
        spec.weekday ?? null,
        spec.dayOfMonth ?? null,
        spec.lastDay ? 1 : 0,
        spec.anchorDate,
        JSON.stringify(roster),
        JSON.stringify(Array.from(excludedSet)),
        plan.nextTurnIndex,
        choreId,
        householdId,
        expectedVersion
      )
  ]

  for (const item of plan.assignments) {
    statements.push(
      db
        .prepare(
          `INSERT INTO jobs (id, household_id, kind, chore_id, title, due_local, time_zone, original_user_id, effective_user_id, status, created_by, created_at)
           VALUES (?, ?, 'chore', ?, ?, ?, ?, ?, ?, 'open', ?, ?)`
        )
        .bind(`job_${crypto.randomUUID()}`, householdId, choreId, title, item.dueLocal, ctx.timeZone, item.userId, item.userId, actorId, nowSeconds)
    )
  }

  await db.batch(statements)
  return { status: 'ok' }
}

/** Archive a chore, cancelling unlocked future occurrences while retaining locked/completed history. */
export async function archiveChore(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  choreId: string,
  nowSeconds: number
): Promise<'archived' | 'unavailable'> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return 'unavailable'
  const today = todayInZone(nowSeconds, ctx.timeZone)
  const existing = await db
    .prepare('SELECT 1 AS hit FROM chores WHERE id = ? AND household_id = ? AND archived_at IS NULL')
    .bind(choreId, householdId)
    .first()
  if (!existing) return 'unavailable'

  await db.batch([
    db
      .prepare(
        `UPDATE chores SET archived_at = ?, version = version + 1
         WHERE id = ? AND household_id = ? AND archived_at IS NULL`
      )
      .bind(nowSeconds, choreId, householdId),
    db
      .prepare(
        `UPDATE job_swaps SET state = 'invalidated', resolved_at = ?
         WHERE household_id = ? AND state = 'pending'
           AND job_id IN (SELECT id FROM jobs WHERE household_id = ? AND chore_id = ? AND status = 'open' AND locked_at IS NULL AND due_local >= ?)`
      )
      .bind(nowSeconds, householdId, householdId, choreId, today),
    db
      .prepare(
        `UPDATE jobs SET status = 'cancelled', version = version + 1
         WHERE household_id = ? AND chore_id = ? AND status = 'open' AND locked_at IS NULL AND due_local >= ?`
      )
      .bind(householdId, choreId, today)
  ])
  return 'archived'
}

/** Create a one-off task assigned to an active household member. */
export async function createTask(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  input: { title: unknown; dueLocal: unknown; assigneeUserId: unknown },
  nowSeconds: number
): Promise<{ status: 'ok'; jobId: string } | { status: 'invalid' | 'forbidden' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'forbidden' }
  const title = typeof input.title === 'string' ? input.title.trim() : ''
  const dueLocal = typeof input.dueLocal === 'string' ? input.dueLocal.trim() : ''
  const assignee = typeof input.assigneeUserId === 'string' ? input.assigneeUserId.trim() : ''
  if (!title || title.length > 120 || !isValidLocalDate(dueLocal) || !assignee) return { status: 'invalid' }

  const activeIds = await loadActiveMemberIds(db, householdId)
  if (!activeIds.has(assignee)) return { status: 'invalid' }

  const jobId = `job_${crypto.randomUUID()}`
  await db
    .prepare(
      `INSERT INTO jobs (id, household_id, kind, chore_id, title, due_local, time_zone, original_user_id, effective_user_id, status, created_by, created_at)
       VALUES (?, ?, 'task', NULL, ?, ?, ?, ?, ?, 'open', ?, ?)`
    )
    .bind(jobId, householdId, title, dueLocal, ctx.timeZone, assignee, assignee, actorId, nowSeconds)
    .run()
  return { status: 'ok', jobId }
}

/** Update or cancel an open one-off task (creator or admin/owner only). */
export async function updateOrCancelTask(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  input: { jobId: string; title?: string; dueLocal?: string; assigneeUserId?: string; cancel?: boolean; expectedVersion: number },
  nowSeconds: number
): Promise<'ok' | 'conflict' | 'unavailable'> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return 'unavailable'
  const job = await db
    .prepare("SELECT * FROM jobs WHERE id = ? AND household_id = ? AND kind = 'task' AND status = 'open'")
    .bind(input.jobId, householdId)
    .first<Record<string, unknown>>()
  if (!job) return 'unavailable'
  if (job.created_by !== actorId && ctx.role !== 'owner' && ctx.role !== 'admin') return 'unavailable'
  if (job.version !== input.expectedVersion) return 'conflict'

  if (input.cancel) {
    const res = await db
      .prepare("UPDATE jobs SET status = 'cancelled', version = version + 1 WHERE id = ? AND household_id = ? AND status = 'open' AND version = ?")
      .bind(input.jobId, householdId, input.expectedVersion)
      .run()
    return (res.meta.changes ?? 0) > 0 ? 'ok' : 'conflict'
  }

  const nextTitle = typeof input.title === 'string' && input.title.trim() ? input.title.trim() : String(job.title)
  const nextDue = typeof input.dueLocal === 'string' && isValidLocalDate(input.dueLocal) ? input.dueLocal : String(job.due_local)
  const nextAssignee = typeof input.assigneeUserId === 'string' && input.assigneeUserId ? input.assigneeUserId : String(job.effective_user_id ?? '')
  const activeIds = await loadActiveMemberIds(db, householdId)
  if (!activeIds.has(nextAssignee)) return 'unavailable'

  const res = await db
    .prepare(
      `UPDATE jobs SET title = ?, due_local = ?, effective_user_id = ?, version = version + 1
       WHERE id = ? AND household_id = ? AND status = 'open' AND version = ?`
    )
    .bind(nextTitle, nextDue, nextAssignee, input.jobId, householdId, input.expectedVersion)
    .run()
  return (res.meta.changes ?? 0) > 0 ? 'ok' : 'conflict'
}

/** Complete an open job as the signed-in actor, recording actor separately from assignee (B3). */
export async function completeJob(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  jobId: string,
  expectedVersion: number,
  nowSeconds: number
): Promise<'completed' | 'conflict' | 'unavailable'> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx || !Number.isInteger(expectedVersion) || expectedVersion < 1) return 'unavailable'
  const job = await db
    .prepare('SELECT id, title, status, version, effective_user_id AS effectiveUserId FROM jobs WHERE id = ? AND household_id = ?')
    .bind(jobId, householdId)
    .first<{ id: string; title: string; status: string; version: number; effectiveUserId: string | null }>()
  if (!job || job.status !== 'open') return 'unavailable'
  if (job.version !== expectedVersion) return 'conflict'

  const op = 'job.complete'
  const key = crypto.randomUUID()
  await db.batch([
    db
      .prepare(
        `INSERT INTO idempotency_keys (actor_id, scope, operation, key, digest, status, response_json, created_at)
         SELECT ?, ?, ?, ?, ?, 200, '{}', ?
         FROM jobs WHERE id = ? AND household_id = ? AND status = 'open' AND version = ?`
      )
      .bind(actorId, householdId, op, key, jobId, nowSeconds, jobId, householdId, expectedVersion),
    db
      .prepare(
        `UPDATE jobs
         SET status = 'completed', completed_by = ?, completed_at = ?, locked_at = COALESCE(locked_at, ?), version = version + 1
         WHERE id = ? AND household_id = ? AND status = 'open' AND version = ?
           AND EXISTS (SELECT 1 FROM idempotency_keys WHERE actor_id = ? AND scope = ? AND operation = ? AND key = ?)`
      )
      .bind(actorId, nowSeconds, nowSeconds, jobId, householdId, expectedVersion, actorId, householdId, op, key),
    db
      .prepare(
        `UPDATE job_swaps SET state = 'invalidated', resolved_at = ?
         WHERE household_id = ? AND job_id = ? AND state = 'pending'
           AND EXISTS (SELECT 1 FROM idempotency_keys WHERE actor_id = ? AND scope = ? AND operation = ? AND key = ?)`
      )
      .bind(nowSeconds, householdId, jobId, actorId, householdId, op, key),
    db
      .prepare(
        `INSERT INTO job_history (id, household_id, job_id, event_type, actor_user_id, target_user_id, detail_json, occurred_at)
         SELECT ?, ?, ?, 'completed', ?, ?, '{}', ?
         WHERE EXISTS (SELECT 1 FROM idempotency_keys WHERE actor_id = ? AND scope = ? AND operation = ? AND key = ?)`
      )
      .bind(`jh_${crypto.randomUUID()}`, householdId, jobId, actorId, job.effectiveUserId, nowSeconds, actorId, householdId, op, key),
    db
      .prepare(
        `INSERT INTO activity_events (id, household_id, event_type, actor_user_id, summary, source_id, created_at)
         SELECT ?, ?, 'work.completed', ?, ?, ?, ?
         WHERE EXISTS (SELECT 1 FROM idempotency_keys WHERE actor_id = ? AND scope = ? AND operation = ? AND key = ?)
         ON CONFLICT DO NOTHING`
      )
      .bind(`evt_${crypto.randomUUID()}`, householdId, actorId, `Completed: ${job.title}`, `${jobId}:v${expectedVersion + 1}`, nowSeconds, actorId, householdId, op, key)
  ])
  const won = await db
    .prepare('SELECT 1 AS hit FROM idempotency_keys WHERE actor_id = ? AND scope = ? AND operation = ? AND key = ?')
    .bind(actorId, householdId, op, key)
    .first()
  return won ? 'completed' : 'conflict'
}

/** Reopen a completed job (completion actor or admin/owner only). */
export async function reopenJob(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  jobId: string,
  expectedVersion: number,
  nowSeconds: number
): Promise<'reopened' | 'conflict' | 'unavailable'> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx || !Number.isInteger(expectedVersion) || expectedVersion < 1) return 'unavailable'
  const job = await db
    .prepare('SELECT status, version, completed_by AS completedBy, effective_user_id AS effectiveUserId FROM jobs WHERE id = ? AND household_id = ?')
    .bind(jobId, householdId)
    .first<{ status: string; version: number; completedBy: string | null; effectiveUserId: string | null }>()
  if (!job || job.status !== 'completed') return 'unavailable'
  if (job.completedBy !== actorId && ctx.role !== 'owner' && ctx.role !== 'admin') return 'unavailable'
  if (job.version !== expectedVersion) return 'conflict'

  const activeIds = await loadActiveMemberIds(db, householdId)
  const restoredAssignee = job.effectiveUserId && activeIds.has(job.effectiveUserId) ? job.effectiveUserId : null

  const res = await db
    .prepare(
      `UPDATE jobs
       SET status = 'open', completed_by = NULL, completed_at = NULL, effective_user_id = ?, version = version + 1
       WHERE id = ? AND household_id = ? AND status = 'completed' AND version = ?`
    )
    .bind(restoredAssignee, jobId, householdId, expectedVersion)
    .run()
  if ((res.meta.changes ?? 0) === 0) return 'conflict'

  await db
    .prepare(
      `INSERT INTO job_history (id, household_id, job_id, event_type, actor_user_id, target_user_id, detail_json, occurred_at)
       VALUES (?, ?, ?, 'reopened', ?, ?, '{}', ?)`
    )
    .bind(`jh_${crypto.randomUUID()}`, householdId, jobId, actorId, restoredAssignee, nowSeconds)
    .run()
  return 'reopened'
}

/** Claim an unassigned open job. */
export async function claimJob(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  jobId: string,
  expectedVersion: number,
  nowSeconds: number
): Promise<'claimed' | 'conflict' | 'unavailable'> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx || !Number.isInteger(expectedVersion) || expectedVersion < 1) return 'unavailable'
  const res = await db
    .prepare(
      `UPDATE jobs SET effective_user_id = ?, version = version + 1
       WHERE id = ? AND household_id = ? AND status = 'open' AND effective_user_id IS NULL AND version = ?`
    )
    .bind(actorId, jobId, householdId, expectedVersion)
    .run()
  if ((res.meta.changes ?? 0) === 0) return 'conflict'
  await db
    .prepare(
      `INSERT INTO job_history (id, household_id, job_id, event_type, actor_user_id, target_user_id, detail_json, occurred_at)
       VALUES (?, ?, ?, 'claimed', ?, ?, '{}', ?)`
    )
    .bind(`jh_${crypto.randomUUID()}`, householdId, jobId, actorId, actorId, nowSeconds)
    .run()
  return 'claimed'
}

/** Request a swap for an open recurring occurrence assigned to the caller. */
export async function requestSwap(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  jobId: string,
  recipientUserId: string,
  nowSeconds: number
): Promise<{ status: 'requested'; swapId: string } | { status: 'unavailable' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx || !recipientUserId || recipientUserId === actorId) return { status: 'unavailable' }

  const activeIds = await loadActiveMemberIds(db, householdId)
  if (!activeIds.has(recipientUserId)) return { status: 'unavailable' }

  const job = await db
    .prepare("SELECT id, chore_id AS choreId, due_local AS dueLocal, effective_user_id AS effectiveUserId, status, version FROM jobs WHERE id = ? AND household_id = ? AND kind = 'chore'")
    .bind(jobId, householdId)
    .first<{ id: string; choreId: string; dueLocal: string; effectiveUserId: string | null; status: string; version: number }>()
  if (!job || job.status !== 'open' || job.effectiveUserId !== actorId) return { status: 'unavailable' }

  const breaks = await loadActiveBreaks(db, householdId)
  if (breaks.some((b) => b.userId === recipientUserId && b.startDate <= job.dueLocal && (b.endDate === null || job.dueLocal <= b.endDate))) {
    return { status: 'unavailable' }
  }

  const swapId = `swap_${crypto.randomUUID()}`
  try {
    await db
      .prepare(
        `INSERT INTO job_swaps (id, household_id, job_id, requester_user_id, recipient_user_id, job_version, state, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`
      )
      .bind(swapId, householdId, jobId, actorId, recipientUserId, job.version, nowSeconds)
      .run()
    return { status: 'requested', swapId }
  } catch {
    return { status: 'unavailable' }
  }
}

/** Respond to or cancel a pending swap request (B3). */
export async function resolveSwap(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  swapId: string,
  action: 'accept' | 'decline' | 'cancel',
  nowSeconds: number
): Promise<'ok' | 'unavailable'> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return 'unavailable'
  const swap = await db
    .prepare('SELECT * FROM job_swaps WHERE id = ? AND household_id = ? AND state = ?')
    .bind(swapId, householdId, 'pending')
    .first<Record<string, unknown>>()
  if (!swap) return 'unavailable'

  if (action === 'cancel') {
    if (swap.requester_user_id !== actorId) return 'unavailable'
    const res = await db
      .prepare("UPDATE job_swaps SET state = 'cancelled', resolved_at = ? WHERE id = ? AND state = 'pending'")
      .bind(nowSeconds, swapId)
      .run()
    return (res.meta.changes ?? 0) > 0 ? 'ok' : 'unavailable'
  }

  if (action === 'decline') {
    if (swap.recipient_user_id !== actorId) return 'unavailable'
    const res = await db
      .prepare("UPDATE job_swaps SET state = 'declined', resolved_at = ? WHERE id = ? AND state = 'pending'")
      .bind(nowSeconds, swapId)
      .run()
    return (res.meta.changes ?? 0) > 0 ? 'ok' : 'unavailable'
  }

  // Accept: recipient only, recheck job open + version + lock + atomic swap
  if (swap.recipient_user_id !== actorId) return 'unavailable'
  const op = 'swap.accept'
  const key = crypto.randomUUID()
  await db.batch([
    db
      .prepare(
        `INSERT INTO idempotency_keys (actor_id, scope, operation, key, digest, status, response_json, created_at)
         SELECT ?, ?, ?, ?, ?, 200, '{}', ?
         FROM job_swaps s
         JOIN jobs j ON j.id = s.job_id AND j.household_id = s.household_id
         WHERE s.id = ? AND s.household_id = ? AND s.state = 'pending' AND s.recipient_user_id = ?
           AND j.status = 'open' AND j.version = s.job_version AND j.effective_user_id = s.requester_user_id`
      )
      .bind(actorId, householdId, op, key, swapId, nowSeconds, swapId, householdId, actorId),
    db
      .prepare(
        `UPDATE jobs
         SET effective_user_id = ?, locked_at = COALESCE(locked_at, ?), version = version + 1
         WHERE id = ? AND household_id = ?
           AND EXISTS (SELECT 1 FROM idempotency_keys WHERE actor_id = ? AND scope = ? AND operation = ? AND key = ?)`
      )
      .bind(actorId, nowSeconds, swap.job_id, householdId, actorId, householdId, op, key),
    db
      .prepare(
        `UPDATE job_swaps SET state = 'accepted', resolved_at = ?
         WHERE id = ? AND state = 'pending'
           AND EXISTS (SELECT 1 FROM idempotency_keys WHERE actor_id = ? AND scope = ? AND operation = ? AND key = ?)`
      )
      .bind(nowSeconds, swapId, actorId, householdId, op, key),
    db
      .prepare(
        `INSERT INTO job_history (id, household_id, job_id, event_type, actor_user_id, target_user_id, detail_json, occurred_at)
         SELECT ?, ?, ?, 'swapped', ?, ?, '{}', ?
         WHERE EXISTS (SELECT 1 FROM idempotency_keys WHERE actor_id = ? AND scope = ? AND operation = ? AND key = ?)`
      )
      .bind(`jh_${crypto.randomUUID()}`, householdId, swap.job_id, actorId, swap.requester_user_id, nowSeconds, actorId, householdId, op, key)
  ])
  const won = await db
    .prepare('SELECT 1 AS hit FROM idempotency_keys WHERE actor_id = ? AND scope = ? AND operation = ? AND key = ?')
    .bind(actorId, householdId, op, key)
    .first()
  return won ? 'ok' : 'unavailable'
}

/** Set or end the signed-in member's own break in the household (B2). */
export async function setMyBreak(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  startDate: string,
  endDate: string | null,
  nowSeconds: number
): Promise<{ status: 'ok'; breakId: string } | { status: 'invalid' | 'forbidden' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'forbidden' }
  if (!isValidLocalDate(startDate) || (endDate !== null && (!isValidLocalDate(endDate) || endDate < startDate))) {
    return { status: 'invalid' }
  }
  const breakId = `brk_${crypto.randomUUID()}`
  await db.batch([
    db
      .prepare('UPDATE member_breaks SET ended_at = ? WHERE household_id = ? AND user_id = ? AND ended_at IS NULL')
      .bind(nowSeconds, householdId, actorId),
    db
      .prepare('INSERT INTO member_breaks (id, household_id, user_id, start_date, end_date, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(breakId, householdId, actorId, startDate, endDate, nowSeconds)
  ])
  return { status: 'ok', breakId }
}

export async function endMyBreak(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  nowSeconds: number
): Promise<'ok' | 'unavailable'> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return 'unavailable'
  const res = await db
    .prepare('UPDATE member_breaks SET ended_at = ? WHERE household_id = ? AND user_id = ? AND ended_at IS NULL')
    .bind(nowSeconds, householdId, actorId)
    .run()
  return (res.meta.changes ?? 0) > 0 ? 'ok' : 'unavailable'
}
