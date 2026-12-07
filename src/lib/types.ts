export type User = {
  id: string
  username: string
  display_name: string
  pin: string
  avatar_url: string | null
  color: string
}

export type Apartment = { id: string; name: string; admin_id: string }

export type JoinRequest = {
  id: string
  apartment_id: string
  user_id: string
  status: 'pending' | 'approved' | 'declined'
  created_at: string
}

/** A housemate as the screens see them */
export type Member = {
  id: string
  name: string
  username: string
  avatarUrl: string | null
  color: string
  away: boolean
  role: 'admin' | 'member'
}

export type Chore = {
  id: string
  title: string
  /** 1 = Monday … 7 = Sunday (ISO weekday) */
  dueWeekday: number
  /** Member ids in rotation order. Editable. */
  rotation: string[]
  /** Monday (yyyy-MM-dd) of the week when rotation[0] had the chore */
  anchorWeek: string
  createdAt: number
}

/** A recurring chore marked done for one week. id = `${choreId}_${weekKey}` */
export type Completion = {
  id: string
  choreId: string
  weekKey: string
  doneBy: string
  doneAt: number
}

/** A one-off custom task on a specific date */
export type OneOffTask = {
  id: string
  title: string
  date: string // yyyy-MM-dd
  assignee: string // member id
  done: boolean
  doneBy?: string
  doneAt?: number
  createdBy: string
  createdAt: number
}

export type FlatState = {
  members: Member[]
  chores: Chore[]
  completions: Completion[]
  tasks: OneOffTask[]
}

export type ItemCollection = 'chores' | 'completions' | 'tasks'

export const emptyState = (): FlatState => ({ members: [], chores: [], completions: [], tasks: [] })
