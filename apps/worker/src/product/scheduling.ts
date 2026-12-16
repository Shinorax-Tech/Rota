export interface ChoreScheduleSpec {
  scheduleKind: 'weekly' | 'fortnightly' | 'monthly' | 'custom'
  intervalCount: number
  unit: 'day' | 'week' | 'month'
  weekday?: number | null
  dayOfMonth?: number | null
  lastDay?: boolean
  anchorDate: string
}

export interface BreakRange {
  userId: string
  startDate: string
  endDate: string | null
}

/** Return true when YYYY-MM-DD is a valid proleptic Gregorian calendar date. */
export function isValidLocalDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!m) return false
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  if (month < 1 || month > 12 || day < 1) return false
  return day <= daysInMonth(year, month)
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function parseLocalDate(value: string): { year: number; month: number; day: number } {
  const parts = value.split('-').map(Number)
  return { year: parts[0] ?? 0, month: parts[1] ?? 0, day: parts[2] ?? 0 }
}

export function formatLocalDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function addDays(localDate: string, delta: number): string {
  const { year, month, day } = parseLocalDate(localDate)
  const dt = new Date(Date.UTC(year, month - 1, day + delta))
  return formatLocalDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate())
}

/** ISO weekday 1 (Monday) .. 7 (Sunday). */
export function isoWeekday(localDate: string): number {
  const { year, month, day } = parseLocalDate(localDate)
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  return dow === 0 ? 7 : dow
}

/** Return the local Monday YYYY-MM-DD of the week containing [localDate]. */
export function mondayOfWeek(localDate: string): string {
  return addDays(localDate, -(isoWeekday(localDate) - 1))
}

/** Convert a UTC epoch seconds timestamp into YYYY-MM-DD in [timeZone]. */
export function todayInZone(nowSeconds: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date(nowSeconds * 1000))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/** Add N months while clamping to month end or restoring the requested day (B2). */
export function addMonthsClamped(anchorDate: string, monthsToAdd: number, requestedDay: number, lastDay: boolean): string {
  const { year, month } = parseLocalDate(anchorDate)
  const totalMonths = year * 12 + (month - 1) + monthsToAdd
  const nextYear = Math.floor(totalMonths / 12)
  const nextMonth = (totalMonths % 12) + 1
  const maxDay = daysInMonth(nextYear, nextMonth)
  const targetDay = lastDay ? maxDay : Math.min(requestedDay, maxDay)
  return formatLocalDate(nextYear, nextMonth, targetDay)
}

/** Generate local due dates in [fromDate, throughDate] inclusive per B2 rules. */
export function generateDueDates(spec: ChoreScheduleSpec, fromDate: string, throughDate: string, maxCount = 200): string[] {
  if (!isValidLocalDate(spec.anchorDate) || !isValidLocalDate(fromDate) || !isValidLocalDate(throughDate)) return []
  if (throughDate < fromDate || throughDate < spec.anchorDate) return []
  const step = Math.max(1, spec.intervalCount)
  const anchor = parseLocalDate(spec.anchorDate)
  const requestedDay = spec.dayOfMonth ?? anchor.day
  const lastDay = Boolean(spec.lastDay)
  const dates: string[] = []

  if (spec.unit === 'day') {
    let cursor = spec.anchorDate
    if (cursor < fromDate) {
      const startMs = Date.UTC(anchor.year, anchor.month - 1, anchor.day)
      const fromParts = parseLocalDate(fromDate)
      const fromMs = Date.UTC(fromParts.year, fromParts.month - 1, fromParts.day)
      const diffDays = Math.floor((fromMs - startMs) / 86400000)
      const jumps = Math.floor(diffDays / step)
      cursor = addDays(spec.anchorDate, jumps * step)
      if (cursor < fromDate) cursor = addDays(cursor, step)
    }
    while (cursor <= throughDate && dates.length < maxCount) {
      if (cursor >= fromDate) dates.push(cursor)
      cursor = addDays(cursor, step)
    }
    return dates
  }

  if (spec.unit === 'week') {
    const weekDays = (spec.scheduleKind === 'fortnightly' ? 2 : step) * 7
    let cursor = spec.anchorDate
    if (spec.weekday && spec.weekday >= 1 && spec.weekday <= 7) {
      const delta = (spec.weekday - isoWeekday(cursor) + 7) % 7
      cursor = addDays(cursor, delta)
    }
    while (cursor <= throughDate && dates.length < maxCount) {
      if (cursor >= fromDate) dates.push(cursor)
      cursor = addDays(cursor, weekDays)
    }
    return dates
  }

  // Monthly or custom N months
  let ordinal = 0
  while (dates.length < maxCount) {
    const due = addMonthsClamped(spec.anchorDate, ordinal * step, requestedDay, lastDay)
    if (due > throughDate) break
    if (due >= spec.anchorDate && due >= fromDate) {
      dates.push(due)
    }
    ordinal++
  }
  return dates
}

export function isOnBreak(breaks: BreakRange[], userId: string, localDate: string): boolean {
  return breaks.some(
    (b) => b.userId === userId && b.startDate <= localDate && (b.endDate === null || localDate <= b.endDate)
  )
}

/** Assign ordered occurrences from [nextTurnIndex], skipping inactive/excluded/on-break members (B2). */
export function assignOccurrences(params: {
  dueDates: string[]
  roster: string[]
  activeUserIds: Set<string>
  excludedUserIds: Set<string>
  breaks: BreakRange[]
  nextTurnIndex: number
}): { assignments: Array<{ dueLocal: string; userId: string | null }>; nextTurnIndex: number } {
  const { dueDates, roster, activeUserIds, excludedUserIds, breaks } = params
  let turn = roster.length > 0 ? params.nextTurnIndex % roster.length : 0
  const assignments: Array<{ dueLocal: string; userId: string | null }> = []

  for (const dueLocal of dueDates) {
    let assigned: string | null = null
    if (roster.length > 0) {
      for (let offset = 0; offset < roster.length; offset++) {
        const idx = (turn + offset) % roster.length
        const candidate = roster[idx]
        if (!candidate || !activeUserIds.has(candidate) || excludedUserIds.has(candidate) || isOnBreak(breaks, candidate, dueLocal)) {
          continue
        }
        assigned = candidate
        turn = (idx + 1) % roster.length
        break
      }
    }
    assignments.push({ dueLocal, userId: assigned })
  }

  return { assignments, nextTurnIndex: turn }
}

/** Compute weekly house score percentage (0..100 or null when no jobs due) and streak summary (B4). */
export function computeWeekStats(jobs: Array<{ status: string }>): { done: number; total: number; percent: number | null; label: string } {
  const countable = jobs.filter((j) => j.status !== 'cancelled')
  const total = countable.length
  const done = countable.filter((j) => j.status === 'completed').length
  if (total === 0) return { done: 0, total: 0, percent: null, label: 'No jobs' }
  const percent = Math.round((done / total) * 100)
  const label = percent >= 80 ? 'Sparkling' : percent >= 50 ? 'Cosy' : 'Getting there'
  return { done, total, percent, label }
}
