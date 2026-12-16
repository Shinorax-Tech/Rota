import {
  addDays,
  differenceInCalendarDays,
  differenceInCalendarWeeks,
  format,
  getDate,
  getDaysInMonth,
  getISOWeek,
  isSameDay,
  parseISO,
  startOfDay,
  startOfISOWeek,
} from 'date-fns'
import type { Chore, Repeat, Completion, FlatState, Member, OneOffTask, Swap } from './types'

export const dayKey = (d: Date) => format(d, 'yyyy-MM-dd')
export const weekKeyOf = (d: Date) => dayKey(startOfISOWeek(d))
export const weekLabel = (weekStart: Date) =>
  `Week ${getISOWeek(weekStart)} · ${format(weekStart, 'd MMM')} – ${format(addDays(weekStart, 6), 'd MMM')}`

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** People who are currently taking part, in the chore's own order */
export function activeRotation(chore: Chore, members: Member[]): string[] {
  const home = new Set(members.filter((m) => !m.away).map((m) => m.id))
  return chore.rotation.filter((id) => home.has(id))
}

export const REPEAT_LABEL: Record<Exclude<Repeat, 'custom'>, string> = { weekly: 'Every week', fortnightly: 'Every 2 weeks', monthly: 'Once a month' }

const monthNo = (d: Date) => d.getFullYear() * 12 + d.getMonth()
const mod = (n: number, m: number) => ((n % m) + m) % m

/** The day a "day N of the month" chore falls on in that month (0 = last day; 31 in a short month = its last day) */
export function monthDayIn(year: number, month: number, day: number) {
  const last = getDaysInMonth(new Date(year, month, 1))
  return new Date(year, month, day <= 0 ? last : Math.min(day, last))
}

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`

/** "Every 3 days", "Every 2 weeks on Saturday", "On the 1st of every month", "Every 2 months on the last day" */
export function repeatText(chore: Pick<Chore, 'repeat' | 'custom' | 'dueWeekday'>): string {
  const repeat = chore.repeat ?? 'weekly'
  const day = WEEKDAYS[chore.dueWeekday - 1]
  if (repeat === 'weekly') return `Every ${day}`
  if (repeat === 'fortnightly') return `Every 2 weeks on ${day}`
  if (repeat === 'monthly') return `First ${day} of every month`
  const c = chore.custom ?? { every: 1, unit: 'week' }
  const n = Math.max(1, c.every)
  if (c.unit === 'day') return n === 1 ? 'Every day' : `Every ${n} days`
  if (c.unit === 'week') return n === 1 ? `Every ${day}` : `Every ${n} weeks on ${day}`
  const md = c.monthDay ? `the ${ordinal(c.monthDay)}` : 'the last day'
  return n === 1 ? `On ${md} of every month` : `Every ${n} months on ${md}`
}

/** Short label for the chore cards: "2 wks", "3 days", "Monthly" … or null for plain weekly */
export function repeatShort(chore: Pick<Chore, 'repeat' | 'custom'>): string | null {
  const repeat = chore.repeat ?? 'weekly'
  if (repeat === 'weekly') return null
  if (repeat === 'fortnightly') return '2 wks'
  if (repeat === 'monthly') return 'Monthly'
  const c = chore.custom ?? { every: 1, unit: 'week' }
  const n = Math.max(1, c.every)
  if (c.unit === 'day') return n === 1 ? 'Daily' : `${n} days`
  if (c.unit === 'week') return n === 1 ? null : `${n} wks`
  return n === 1 ? 'Monthly' : `${n} months`
}

/**
 * Which turn of this chore falls in the week starting at weekStart (0 = the turn of
 * rotation[0], 1 = the next person's …), or null when the chore isn't due that week.
 * Weekly: every week. Every 2 weeks: the anchor week, then every other week.
 * Monthly: the week holding the first due day (e.g. first Saturday) of each month.
 * For chores that can come more than once a week (custom, every few days) use occurrences().
 */
export function turnIn(chore: Chore, weekStart: Date): number | null {
  const occ = occurrences(chore, weekStart)
  return occ.length ? occ[0].turn : null
}

/** One time a chore comes round */
export type Occurrence = {
  date: Date
  /** 0 = rotation[0]'s turn, then counting up (negative before the anchor) */
  turn: number
  /** Week key (yyyy-MM-dd of the Monday) for chores that come at most once a week, the day itself for every-few-days chores. Completions and swaps are keyed by it. */
  key: string
}

/** Every time this chore comes round in the week starting at weekStart */
export function occurrences(chore: Chore, weekStart: Date): Occurrence[] {
  const wk = dayKey(weekStart)
  const due = addDays(weekStart, chore.dueWeekday - 1)
  const anchor = parseISO(chore.anchorWeek)
  const n = differenceInCalendarWeeks(weekStart, anchor, { weekStartsOn: 1 })
  switch (chore.repeat ?? 'weekly') {
    case 'weekly':
      return [{ date: due, turn: n, key: wk }]
    case 'fortnightly':
      return n % 2 === 0 ? [{ date: due, turn: n / 2, key: wk }] : []
    case 'monthly': {
      if (getDate(due) > 7) return []
      const anchorDue = addDays(anchor, chore.dueWeekday - 1)
      const first = monthNo(anchorDue) + (getDate(anchorDue) > 7 ? 1 : 0)
      return [{ date: due, turn: monthNo(due) - first, key: wk }]
    }
    case 'custom': {
      const c = chore.custom ?? { every: 1, unit: 'week' }
      const every = Math.max(1, Math.round(c.every))
      const start = parseISO(chore.anchorDate ?? chore.anchorWeek)
      if (c.unit === 'week') {
        const w = differenceInCalendarWeeks(weekStart, start, { weekStartsOn: 1 })
        return mod(w, every) === 0 ? [{ date: due, turn: w / every, key: wk }] : []
      }
      const out: Occurrence[] = []
      for (let i = 0; i < 7; i++) {
        const d = addDays(weekStart, i)
        if (c.unit === 'day') {
          const k = differenceInCalendarDays(d, start)
          if (mod(k, every) === 0) out.push({ date: d, turn: k / every, key: dayKey(d) })
        } else {
          const m = monthNo(d) - monthNo(start)
          if (mod(m, every) === 0 && isSameDay(d, monthDayIn(d.getFullYear(), d.getMonth(), c.monthDay ?? 1)))
            out.push({ date: d, turn: m / every, key: wk })
        }
      }
      return out
    }
  }
}

/** Every-few-days chores are keyed by day, so they can come round more than once a week */
export const keyedByDay = (chore: Chore) => chore.repeat === 'custom' && chore.custom?.unit === 'day'

/**
 * The next time this chore comes round from `from` on: from that day for every-few-days
 * chores, from that week for the rest (so this week's turn counts even if its day has passed).
 * `after` skips that one and gives the time after it.
 */
export function nextOccurrence(chore: Chore, from: Date, after?: Occurrence): Occurrence | undefined {
  const day = startOfDay(from)
  let w = startOfISOWeek(from)
  // Every 12 months on the 31st is the longest gap: about 53 weeks
  for (let i = 0; i < 60; i++, w = addDays(w, 7)) {
    for (const o of occurrences(chore, w)) {
      if (keyedByDay(chore) && o.date < day) continue
      if (after && o.date <= after.date) continue
      return o
    }
  }
  return undefined
}

/** The next week (from weekStart on) when this chore is due */
export function nextDueWeek(chore: Chore, weekStart: Date, after = false): Date {
  const o = nextOccurrence(chore, after ? addDays(weekStart, 7) : weekStart)
  return o ? startOfISOWeek(o.date) : weekStart
}

/** Whose turn number `turn` is, among the people taking part (undefined if nobody is) */
export function assigneeForTurn(chore: Chore, members: Member[], turn: number): string | undefined {
  const order = activeRotation(chore, members)
  if (order.length === 0) return undefined
  return order[mod(turn, order.length)]
}

/** Who has this chore in the week starting at weekStart (undefined if it isn't due then) */
export function assigneeFor(chore: Chore, members: Member[], weekStart: Date): string | undefined {
  const n = turnIn(chore, weekStart)
  return n === null ? undefined : assigneeForTurn(chore, members, n)
}

/** A swap that moved this chore from its rota person to someone else this week */
export function acceptedSwap(state: Pick<FlatState, 'swaps'>, choreId: string, weekKey: string, rotaPerson?: string) {
  return state.swaps.find((s) => s.choreId === choreId && s.weekKey === weekKey && s.status === 'accepted' && s.from === rotaPerson)
}

export type WeekItem =
  | {
      kind: 'chore'
      key: string
      chore: Chore
      date: Date
      assignee?: string
      /** Who the rota gave it to, when a swap moved it to someone else */
      rotaAssignee?: string
      swap?: Swap
      completion?: Completion
    }
  | { kind: 'task'; key: string; task: OneOffTask; date: Date; assignee: string }

/** Everything that falls into the week starting at weekStart */
export function itemsForWeek(state: FlatState, weekStart: Date): WeekItem[] {
  const end = addDays(weekStart, 6)
  const chores: WeekItem[] = state.chores.flatMap((chore) =>
    occurrences(chore, weekStart).map((o): WeekItem => {
      const rota = assigneeForTurn(chore, state.members, o.turn)
      const swap = acceptedSwap(state, chore.id, o.key, rota)
      return {
        kind: 'chore',
        key: `${chore.id}_${o.key}`,
        chore,
        date: o.date,
        assignee: swap ? swap.to : rota,
        rotaAssignee: rota,
        swap,
        completion: state.completions.find((c) => c.id === `${chore.id}_${o.key}`),
      }
    }),
  )
  const tasks: WeekItem[] = state.tasks
    .filter((t) => {
      const d = parseISO(t.date)
      return d >= weekStart && d <= end
    })
    .map((task) => ({ kind: 'task', key: task.id, task, date: parseISO(task.date), assignee: task.assignee }))
  return [...chores, ...tasks].sort((a, b) => a.date.getTime() - b.date.getTime())
}

export const isDone = (item: WeekItem) => (item.kind === 'chore' ? !!item.completion : item.task.done)

export const itemTitle = (item: WeekItem) => (item.kind === 'chore' ? item.chore.title : item.task.title)
