import {
  addDays,
  differenceInCalendarWeeks,
  format,
  getISOWeek,
  parseISO,
  startOfISOWeek,
} from 'date-fns'
import type { Chore, Completion, FlatState, Member, OneOffTask, Swap } from './types'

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

/** Who has this chore in the week starting at weekStart */
export function assigneeFor(chore: Chore, members: Member[], weekStart: Date): string | undefined {
  const order = activeRotation(chore, members)
  if (order.length === 0) return undefined
  const n = differenceInCalendarWeeks(weekStart, parseISO(chore.anchorWeek), { weekStartsOn: 1 })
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
  const chores: WeekItem[] = state.chores.map((chore) => {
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
