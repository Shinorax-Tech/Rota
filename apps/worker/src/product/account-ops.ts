import type { D1LikeDatabase } from './d1-spike.ts'
import type { VerifiedSession } from './identity.ts'
import { requireVerifiedOperator, writeAdminAudit } from './operator.ts'
import { getActiveMemberContext } from './work.ts'

const MANUAL_DAY_SECONDS = 12 * 3600
const ON_THE_WAY_SECONDS = 3600

/** Return current non-expired presence states for active members of the household (B7). */
export async function listPresence(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  nowSeconds: number
): Promise<{ status: 'ok'; members: Array<Record<string, unknown>> } | { status: 'forbidden' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'forbidden' }

  const { results } = await db
    .prepare(
      `SELECT m.user_id AS userId, p.status, p.source, p.hidden, p.updated_at AS updatedAt, p.expires_at AS expiresAt
       FROM household_memberships m
       LEFT JOIN presence_states p ON p.household_id = m.household_id AND p.user_id = m.user_id
       WHERE m.household_id = ? AND m.ended_at IS NULL
       ORDER BY m.joined_at, m.id`
    )
    .bind(householdId)
    .all<{ userId: string; status: string | null; source: string | null; hidden: number | null; updatedAt: number | null; expiresAt: number | null }>()

  return {
    status: 'ok',
    members: results.map((r) => {
      const expired = r.expiresAt !== null && r.expiresAt <= nowSeconds
      const isHidden = Boolean(r.hidden) || r.status === 'hidden'
      // Hidden appears identical to unset to peers (B7 / J09).
      const visibleStatus = !r.status || isHidden || expired ? 'unset' : r.status
      return {
        userId: r.userId,
        status: visibleStatus,
        hidden: r.userId === actorId ? isHidden : false,
        updatedAt: visibleStatus === 'unset' ? null : r.updatedAt,
        expiresAt: visibleStatus === 'unset' ? null : r.expiresAt
      }
    })
  }
}

/** Set caller's presence status; hidden clears visibility immediately (B7). */
export async function setPresence(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  input: { status: string; source?: string; deviceId?: string; sequence?: number },
  nowSeconds: number
): Promise<'ok' | 'ignored' | 'unavailable'> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return 'unavailable'
  if (!['home', 'out', 'on_the_way', 'hidden'].includes(input.status)) return 'unavailable'
  const source = input.source === 'auto' ? 'auto' : 'manual'
  const deviceId = typeof input.deviceId === 'string' ? input.deviceId.slice(0, 80) : ''
  const seq = typeof input.sequence === 'number' && Number.isInteger(input.sequence) && input.sequence > 0 ? input.sequence : 1

  const existing = await db
    .prepare('SELECT source, hidden, sequence, expires_at AS expiresAt FROM presence_states WHERE household_id = ? AND user_id = ?')
    .bind(householdId, actorId)
    .first<{ source: string; hidden: number; sequence: number; expiresAt: number | null }>()

  if (source === 'auto') {
    if (existing?.hidden === 1) return 'ignored'
    if (existing?.source === 'manual' && existing.expiresAt !== null && existing.expiresAt > nowSeconds) return 'ignored'
    if (existing && seq < existing.sequence) return 'ignored'
  }

  const hidden = input.status === 'hidden' ? 1 : 0
  const expiresAt = hidden
    ? null
    : input.status === 'on_the_way'
      ? nowSeconds + ON_THE_WAY_SECONDS
      : nowSeconds + MANUAL_DAY_SECONDS

  await db
    .prepare(
      `INSERT INTO presence_states (household_id, user_id, status, source, hidden, device_id, sequence, updated_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (household_id, user_id) DO UPDATE SET
         status = excluded.status, source = excluded.source, hidden = excluded.hidden,
         device_id = excluded.device_id, sequence = excluded.sequence,
         updated_at = excluded.updated_at, expires_at = excluded.expires_at`
    )
    .bind(householdId, actorId, input.status, source, hidden, deviceId, seq, nowSeconds, expiresAt)
    .run()
  return 'ok'
}

export async function getNotificationPreferences(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string
): Promise<{ status: 'ok'; pushEnabled: boolean; emailEnabled: boolean; categories: string[] } | { status: 'forbidden' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'forbidden' }
  const row = await db
    .prepare('SELECT push_enabled AS pushEnabled, email_enabled AS emailEnabled, categories_json AS categoriesJson FROM notification_preferences WHERE household_id = ? AND user_id = ?')
    .bind(householdId, actorId)
    .first<{ pushEnabled: number; emailEnabled: number; categoriesJson: string }>()
  if (!row) {
    return {
      status: 'ok',
      pushEnabled: true,
      emailEnabled: false,
      categories: ['chores', 'swaps', 'joins', 'reactions', 'shopping', 'money', 'members', 'completion']
    }
  }
  return {
    status: 'ok',
    pushEnabled: Boolean(row.pushEnabled),
    emailEnabled: Boolean(row.emailEnabled),
    categories: JSON.parse(row.categoriesJson) as string[]
  }
}

export async function saveNotificationPreferences(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  input: { pushEnabled: boolean; emailEnabled: boolean; categories: string[] },
  nowSeconds: number
): Promise<'ok' | 'forbidden'> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return 'forbidden'
  const allowed = new Set(['chores', 'swaps', 'joins', 'reactions', 'shopping', 'money', 'members', 'completion'])
  const categories = Array.from(new Set(input.categories.filter((c) => allowed.has(c))))
  await db
    .prepare(
      `INSERT INTO notification_preferences (household_id, user_id, push_enabled, email_enabled, categories_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (household_id, user_id) DO UPDATE SET
         push_enabled = excluded.push_enabled, email_enabled = excluded.email_enabled,
         categories_json = excluded.categories_json, updated_at = excluded.updated_at`
    )
    .bind(householdId, actorId, input.pushEnabled ? 1 : 0, input.emailEnabled ? 1 : 0, JSON.stringify(categories), nowSeconds)
    .run()
  return 'ok'
}

export async function registerDevice(
  db: D1LikeDatabase,
  actorId: string,
  input: { deviceId: string; platform: string; pushToken: string; activeHouseholdId?: string },
  nowSeconds: number
): Promise<'ok' | 'invalid'> {
  if (!input.deviceId || !['android', 'ios', 'other'].includes(input.platform)) return 'invalid'
  await db
    .prepare(
      `INSERT INTO user_devices (id, user_id, platform, push_token, active_household_id, generation, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)
       ON CONFLICT (id) DO UPDATE SET
         user_id = excluded.user_id, platform = excluded.platform, push_token = excluded.push_token,
         active_household_id = excluded.active_household_id, generation = user_devices.generation + 1, updated_at = excluded.updated_at`
    )
    .bind(input.deviceId.slice(0, 100), actorId, input.platform, input.pushToken.slice(0, 512), input.activeHouseholdId ?? null, nowSeconds)
    .run()
  return 'ok'
}

export async function getProfile(db: D1LikeDatabase, actorId: string): Promise<{ userId: string; displayName: string }> {
  const row = await db
    .prepare('SELECT display_name AS displayName FROM user_profiles WHERE user_id = ?')
    .bind(actorId)
    .first<{ displayName: string }>()
  return { userId: actorId, displayName: row?.displayName ?? '' }
}

export async function updateProfile(db: D1LikeDatabase, actorId: string, displayNameRaw: string, nowSeconds: number): Promise<'ok' | 'invalid'> {
  const displayName = displayNameRaw.trim()
  if (displayName.length > 80) return 'invalid'
  await db
    .prepare(
      `INSERT INTO user_profiles (user_id, display_name, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET display_name = excluded.display_name, updated_at = excluded.updated_at`
    )
    .bind(actorId, displayName, nowSeconds)
    .run()
  return 'ok'
}

/** Check blockers and initiate tracked account deletion only when zero active memberships exist (A07–A08). */
export async function requestAccountDeletion(
  db: D1LikeDatabase,
  actorId: string,
  nowSeconds: number
): Promise<{ status: 'deleting' } | { status: 'blocked'; blockingHouseholds: Array<{ id: string; name: string; role: string }> }> {
  const { results: memberships } = await db
    .prepare(
      `SELECT h.id, h.name, m.role
       FROM household_memberships m
       JOIN households h ON h.id = m.household_id AND h.state = 'active'
       WHERE m.user_id = ? AND m.ended_at IS NULL`
    )
    .bind(actorId)
    .all<{ id: string; name: string; role: string }>()

  if (memberships.length > 0) {
    return { status: 'blocked', blockingHouseholds: memberships }
  }

  await db.batch([
    db.prepare("UPDATE app_users SET state = 'deleting', updated_at = ? WHERE id = ? AND state = 'active'").bind(nowSeconds, actorId),
    db
      .prepare("UPDATE household_join_requests SET state = 'cancelled', resolved_at = ?, version = version + 1 WHERE applicant_id = ? AND state = 'pending'")
      .bind(nowSeconds, actorId)
  ])
  return { status: 'deleting' }
}

export async function listMyCases(db: D1LikeDatabase, actorId: string): Promise<Array<Record<string, unknown>>> {
  const { results } = await db
    .prepare(
      `SELECT id, household_id AS householdId, kind, status, summary, resolution_note AS resolutionNote, created_at AS createdAt
       FROM support_and_privacy_cases
       WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`
    )
    .bind(actorId)
    .all<Record<string, unknown>>()
  return results
}

export async function submitCase(
  db: D1LikeDatabase,
  actorId: string,
  input: { kind: string; summary: string; householdId?: string; evidenceRef?: string },
  nowSeconds: number
): Promise<{ status: 'ok'; caseId: string } | { status: 'invalid' }> {
  if (!['privacy_export', 'erasure_help', 'support', 'abuse', 'dispute'].includes(input.kind)) return { status: 'invalid' }
  const summary = input.summary.trim()
  if (!summary || summary.length > 500) return { status: 'invalid' }
  const caseId = `case_${crypto.randomUUID()}`
  await db
    .prepare(
      `INSERT INTO support_and_privacy_cases (id, user_id, household_id, kind, status, summary, evidence_ref, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'open', ?, ?, ?, ?)`
    )
    .bind(caseId, actorId, input.householdId ?? null, input.kind, summary, (input.evidenceRef ?? '').slice(0, 120), nowSeconds, nowSeconds)
    .run()
  return { status: 'ok', caseId }
}

function scrubDiagnosticText(raw: string): string {
  return raw
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/\b(?:pk|sk)_(?:test|live)_[A-Za-z0-9]+/g, '[key]')
    .replace(/\bwhsec_[A-Za-z0-9+/=]+/g, '[secret]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [token]')
    .replace(/\?[^\s]*/g, '')
    .slice(0, 240)
}

/** Record a scrubbed client error report, reopening any previously resolved group (6.13). */
export async function recordClientError(
  db: D1LikeDatabase,
  actorId: string,
  input: { screen: string; appVersion: string; deviceClass: string; message: string; householdId?: string },
  nowSeconds: number
): Promise<{ status: 'ok'; id: string }> {
  const screen = scrubDiagnosticText(input.screen || 'unknown').slice(0, 64)
  const message = scrubDiagnosticText(input.message || 'error')
  const fingerprint = `${screen}:${message.slice(0, 80)}`
  const id = `err_${crypto.randomUUID()}`
  await db
    .prepare(
      `INSERT INTO client_error_reports (id, fingerprint, user_id, household_id, screen, app_version, device_class, message, state, occurrences, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', 1, ?)
       ON CONFLICT (fingerprint) DO UPDATE SET
         state = 'open', occurrences = client_error_reports.occurrences + 1, last_seen_at = excluded.last_seen_at`
    )
    .bind(
      id,
      fingerprint,
      actorId,
      input.householdId ?? null,
      screen,
      (input.appVersion || '0.1.0').slice(0, 32),
      (input.deviceClass || 'unknown').slice(0, 32),
      message,
      nowSeconds
    )
    .run()
  return { status: 'ok', id }
}

/** Scoped platform operator read/resolve endpoints with mandatory MFA and audit trail. */
export async function handleOperatorCasesList(
  db: D1LikeDatabase,
  session: VerifiedSession,
  requestId: string,
  nowSeconds: number
): Promise<Response> {
  const op = await requireVerifiedOperator(db, session, 'ops:read')
  if (!op) {
    return Response.json({ error: { code: 'FORBIDDEN', message: 'Operator capability required.', requestId } }, { status: 403 })
  }
  await writeAdminAudit(db, {
    actorUserId: op.userId,
    scope: 'ops:read',
    action: 'operator.cases.list',
    targetRef: 'cases',
    reason: 'Operator case review',
    outcome: 'allowed',
    requestId,
    occurredAt: nowSeconds
  })
  const { results } = await db
    .prepare('SELECT id, user_id AS userId, household_id AS householdId, kind, status, summary, created_at AS createdAt FROM support_and_privacy_cases ORDER BY created_at DESC LIMIT 100')
    .all<Record<string, unknown>>()
  const { results: errors } = await db
    .prepare('SELECT id, fingerprint, screen, app_version AS appVersion, device_class AS deviceClass, message, state, occurrences, last_seen_at AS lastSeenAt FROM client_error_reports ORDER BY last_seen_at DESC LIMIT 100')
    .all<Record<string, unknown>>()
  return Response.json({ cases: results, errors }, { status: 200 })
}

export async function handleOperatorResolve(
  db: D1LikeDatabase,
  session: VerifiedSession,
  requestId: string,
  input: { kind: 'case' | 'error'; id: string; note?: string },
  nowSeconds: number
): Promise<Response> {
  const op = await requireVerifiedOperator(db, session, 'ops:read')
  if (!op) {
    return Response.json({ error: { code: 'FORBIDDEN', message: 'Operator capability required.', requestId } }, { status: 403 })
  }
  if (!input.id) {
    return Response.json({ error: { code: 'INVALID_REQUEST', message: 'Target ID required.', requestId } }, { status: 400 })
  }
  if (input.kind === 'case') {
    await db
      .prepare("UPDATE support_and_privacy_cases SET status = 'resolved', resolution_note = ?, updated_at = ? WHERE id = ?")
      .bind((input.note ?? 'Resolved by operator').slice(0, 300), nowSeconds, input.id)
      .run()
  } else {
    await db
      .prepare("UPDATE client_error_reports SET state = 'resolved' WHERE id = ?")
      .bind(input.id)
      .run()
  }
  await writeAdminAudit(db, {
    actorUserId: op.userId,
    scope: 'ops:read',
    action: input.kind === 'case' ? 'operator.case.resolve' : 'operator.error.resolve',
    targetRef: input.id,
    reason: (input.note ?? 'Resolved').slice(0, 120),
    outcome: 'allowed',
    requestId,
    occurredAt: nowSeconds
  })
  return Response.json({ status: 'resolved' }, { status: 200 })
}
