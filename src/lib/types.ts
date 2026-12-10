export type User = {
  id: string
  username: string
  display_name: string
  avatar_url: string | null
  color: string
}

export type Apartment = { id: string; name: string; admin_id: string; /** Path in the flat-photos bucket (supabase/flat-photo.sql) */ photo?: string | null }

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
  /** On a break: the chore rota skips them while this is on */
  away: boolean
  role: 'admin' | 'member'
  /** Home or out right now, for the others to see. Never changes the rota. */
  presence?: Presence | null
  /** When they last set it (ms) */
  presenceAt?: number
}

export type Presence = 'home' | 'out' | 'on_way'

export type Chore = {
  id: string
  title: string
  /** 1 = Monday … 7 = Sunday (ISO weekday) */
  dueWeekday: number
  /** Member ids in rotation order. Editable. */
  rotation: string[]
  /** Monday (yyyy-MM-dd) of the week when rotation[0] had the chore */
  anchorWeek: string
  /** How often it comes round. Missing means weekly (older chores). */
  repeat?: Repeat
  /** repeat 'custom': every N days, weeks or months */
  custom?: CustomRepeat
  /** repeat 'custom': the date (yyyy-MM-dd) of rotation[0]'s turn; turns are counted from here */
  anchorDate?: string
  createdAt: number
}

export type Repeat = 'weekly' | 'fortnightly' | 'monthly' | 'custom'

/**
 * Every 3 days, every 3 weeks on Saturday, on the 1st of every month, every 2 months on the
 * last day… Weeks use the chore's dueWeekday.
 */
export type CustomRepeat = {
  every: number
  unit: 'day' | 'week' | 'month'
  /** unit 'month': day of the month, 1–31 (shorter months use their last day), or 0 for the last day */
  monthDay?: number
}

/** A recurring chore marked done for one turn. id = `${choreId}_${weekKey}`; chores that repeat every few days use the day instead of the week */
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

/** "Can you take my chore this week?" id = `${choreId}_${weekKey}_${from}` */
export type Swap = {
  id: string
  choreId: string
  choreTitle: string
  weekKey: string
  from: string
  to: string
  status: 'pending' | 'accepted' | 'declined' | 'cancelled'
  createdAt: number
  answeredAt?: number
}

/** One person's emoji on one feed event. id = `${targetId}_${userId}_${emoji}` */
export type ReactionItem = { id: string; targetId: string; userId: string; emoji: string; at: number }

export type ShoppingItem = {
  id: string
  label: string
  addedBy: string
  addedAt: number
  done: boolean
  doneBy?: string
  doneAt?: number
}

/** Money: amounts in cents. A normal expense is split evenly; a settle-up is one person paying another back. */
export type Expense = {
  id: string
  kind: 'expense' | 'settle'
  title: string
  amount: number
  paidBy: string
  /** expense: who shares it (paidBy included if they share). settle: [the person paid back] */
  split: string[]
  at: number
  /** Who typed it in (may differ from paidBy). Missing on older entries. */
  addedBy?: string
  /** Receipt photos and PDF bills (receipts bucket, db/receipts.sql) */
  files?: ExpenseFile[]
}

/** A receipt or bill attached to an expense */
export type ExpenseFile = {
  /** "<flat>/<uuid>.jpg" or ".pdf" in the receipts bucket */
  path: string
  kind: 'image' | 'pdf'
  /** The file's own name, for PDFs ("Rechnung-11-2026.pdf") */
  name: string
  /** Bytes */
  size: number
  addedBy: string
}

/** One entry on the flat info board: Wi-Fi, a contact (landlord, Hausmeister…) or a note (quiet hours…) */
export type InfoItem = {
  id: string
  kind: 'wifi' | 'contact' | 'note'
  /** Wi-Fi: network name. Contact: who they are, like "Landlord". Note: heading, like "Quiet hours". */
  title: string
  /** Wi-Fi password, hidden until someone taps to show it */
  secret?: string
  name?: string
  phone?: string
  email?: string
  /** Note text */
  body?: string
  updatedBy: string
  updatedAt: number
}

/** The kinds of push notification people can switch on and off */
export type NotifyKind = 'chores' | 'swaps' | 'joins' | 'reactions' | 'shopping' | 'money' | 'members' | 'finished' | 'chat'

/** Notification choices per person. id = user id */
export type NotifyPrefs = { id: string; master: boolean } & Record<NotifyKind, boolean>

export const DEFAULT_PREFS: Omit<NotifyPrefs, 'id'> = {
  master: true,
  chores: true,
  swaps: true,
  joins: true,
  reactions: true,
  shopping: true,
  money: true,
  members: true,
  finished: true,
  chat: true,
}

export type FlatState = {
  members: Member[]
  chores: Chore[]
  completions: Completion[]
  tasks: OneOffTask[]
  swaps: Swap[]
  reactions: ReactionItem[]
  shopping: ShoppingItem[]
  expenses: Expense[]
  prefs: NotifyPrefs[]
  info: InfoItem[]
}

export type CoreCollection = 'chores' | 'completions' | 'tasks'
export type ExtraCollection = 'swaps' | 'reactions' | 'shopping' | 'expenses' | 'prefs' | 'info'
export type ItemCollection = CoreCollection | ExtraCollection
export const EXTRA_COLS: ExtraCollection[] = ['swaps', 'reactions', 'shopping', 'expenses', 'prefs', 'info']

export const emptyState = (): FlatState => ({
  members: [],
  chores: [],
  completions: [],
  tasks: [],
  swaps: [],
  reactions: [],
  shopping: [],
  expenses: [],
  prefs: [],
  info: [],
})
