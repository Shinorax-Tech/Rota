import {
  addDays,
  differenceInCalendarWeeks,
  format,
  getDate,
  getISOWeek,
  parseISO,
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

export const REPEAT_LABEL: Record<Repeat, string> = { weekly: 'Every week', fortnightly: 'Every 2 weeks', monthly: 'Once a month' }

const monthNo = (d: Date) => d.getFullYear() * 12 + d.getMonth()

/**
 * Which turn of this chore falls in the week starting at weekStart (0 = the turn of
 * rotation[0], 1 = the next person's …), or null when the chore isn't due that week.
 * Weekly: every week. Every 2 weeks: the anchor week, then every other week.
 * Monthly: the week holding the first due day (e.g. first Saturday) of each month.
 */
export function turnIn(chore: Chore, weekStart: Date): number | null {
  const anchor = parseISO(chore.anchorWeek)
  const n = differenceInCalendarWeeks(weekStart, anchor, { weekStartsOn: 1 })
  switch (chore.repeat ?? 'weekly') {
    case 'weekly':
      return n
    case 'fortnightly':
      return n % 2 === 0 ? n / 2 : null
    case 'monthly': {
      const due = addDays(weekStart, chore.dueWeekday - 1)
      if (getDate(due) > 7) return null
      const anchorDue = addDays(anchor, chore.dueWeekday - 1)
      const first = monthNo(anchorDue) + (getDate(anchorDue) > 7 ? 1 : 0)
      return monthNo(due) - first
    }
  }
}

/** The next week (from weekStart on) when this chore is due */
export function nextDueWeek(chore: Chore, weekStart: Date, after = false): Date {
  let w = after ? addDays(weekStart, 7) : weekStart
  for (let i = 0; i < 6 && turnIn(chore, w) === null; i++) w = addDays(w, 7)
  return w
}

/** Who has this chore in the week starting at weekStart (undefined if it isn't due then) */
export function assigneeFor(chore: Chore, members: Member[], weekStart: Date): string | undefined {
  const order = activeRotation(chore, members)
  const n = turnIn(chore, weekStart)
  if (order.length === 0 || n === null) return undefined
  return order[((n % order.length) + order.length) % order.length]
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
  const wk = dayKey(weekStart)
  const end = addDays(weekStart, 6)
  const chores: WeekItem[] = state.chores.filter((chore) => turnIn(chore, weekStart) !== null).map((chore) => {
    const rota = assigneeFor(chore, state.members, weekStart)
    const swap = acceptedSwap(state, chore.id, wk, rota)
    return {
      kind: 'chore',
      key: `${chore.id}_${wk}`,
      chore,
      date: addDays(weekStart, chore.dueWeekday - 1),
      assignee: swap ? swap.to : rota,
      rotaAssignee: rota,
      swap,
      completion: state.completions.find((c) => c.id === `${chore.id}_${wk}`),
    }
  })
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
