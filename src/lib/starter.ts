import { weekKeyOf } from './rotation'
import type { Chore } from './types'

const starter: Array<[string, number]> = [
  ['Clean the kitchen', 7],
  ['Clean the bathroom', 6],
  ['Take out trash & recycling', 1],
  ['Vacuum & mop the hallway', 6],
]

export const starterChores = (adminId: string): Chore[] =>
  starter.map(([title, dueWeekday], i) => ({
    id: `c-${i}-${Date.now().toString(36)}`,
    title,
    dueWeekday,
    rotation: [adminId],
    anchorWeek: weekKeyOf(new Date()),
    createdAt: Date.now() + i,
  }))
