import { addWeeks, endOfDay, startOfISOWeek } from 'date-fns'
import { isDone, itemsForWeek, itemTitle } from './rotation'
import type { FlatState } from './types'

/** A week's jobs, leaving out chores that didn't exist yet that week */
function jobs(state: FlatState, week: Date) {
  return itemsForWeek(state, week).filter((it) => it.kind !== 'chore' || startOfISOWeek(it.chore.createdAt) <= week)
}

/**
 * Weekly streak: how many weeks in a row someone did every job that was theirs.
 * The current week counts once all of this week's jobs are done; until then it
 * doesn't break the streak. Weeks with nothing to do (away) are skipped.
 */
export function weeklyStreak(state: FlatState, memberId: string, now = new Date()) {
  const firstWeek = startOfISOWeek(new Date(Math.min(...state.chores.map((c) => c.createdAt), now.getTime())))
  let week = startOfISOWeek(now)
  let streak = 0
  for (let i = 0; i < 52 && week >= firstWeek; i++, week = addWeeks(week, -1)) {
    const mine = jobs(state, week).filter((it) => it.assignee === memberId)
    if (!mine.length) continue
    if (mine.every(isDone)) streak++
    else if (i === 0) continue // this week isn't over yet
    else break
  }
  return streak
}

/**
 * Friendly house score out of 100: jobs done out of jobs that were due,
 * over the last four weeks. Jobs not due yet don't count against anyone.
 */
export function houseScore(state: FlatState, now = new Date()) {
  const today = endOfDay(now)
  let due = 0
  let done = 0
  for (let i = 0; i < 4; i++) {
    for (const it of jobs(state, addWeeks(startOfISOWeek(now), -i))) {
      if (!it.assignee) continue
      if (it.date > today && !isDone(it)) continue
      due++
      if (isDone(it)) done++
    }
  }
  return due ? { score: Math.round((done / due) * 100), done, due } : null
}

export type FeedEvent = { id: string; who: string; text: string; detail?: string; at: number; kind: 'chore' | 'task' | 'swap' | 'shop' | 'money' }

/** Everything people did lately, newest first */
export function activity(state: FlatState, days = 21): FeedEvent[] {
  const since = Date.now() - days * 86400000
  const choreTitle = (id: string) => state.chores.find((c) => c.id === id)?.title ?? 'a chore'
  const name = (id: string) => state.members.find((m) => m.id === id)?.name ?? 'Someone'
  const euro = (cents: number) => (cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })
  const ev: FeedEvent[] = []
  for (const c of state.completions) ev.push({ id: c.id, who: c.doneBy, text: `ticked ${choreTitle(c.choreId)}`, at: c.doneAt, kind: 'chore' })
  for (const t of state.tasks) if (t.done && t.doneBy && t.doneAt) ev.push({ id: t.id, who: t.doneBy, text: `ticked ${t.title}`, at: t.doneAt, kind: 'task' })
  for (const s of state.swaps)
    if (s.status === 'accepted' && s.answeredAt) ev.push({ id: s.id, who: s.to, text: `took ${s.choreTitle} for ${name(s.from)}`, at: s.answeredAt, kind: 'swap' })
  for (const s of state.shopping) if (s.done && s.doneBy && s.doneAt) ev.push({ id: s.id, who: s.doneBy, text: `bought ${s.label}`, at: s.doneAt, kind: 'shop' })
  for (const e of state.expenses)
    ev.push(
      e.kind === 'settle'
        ? { id: e.id, who: e.paidBy, text: `paid ${name(e.split[0])} back ${euro(e.amount)}`, at: e.at, kind: 'money' }
        : { id: e.id, who: e.paidBy, text: `paid ${euro(e.amount)} for ${e.title}`, at: e.at, kind: 'money' },
    )
  return ev.filter((e) => e.at >= since).sort((a, b) => b.at - a.at).slice(0, 40)
}

/** Net balance per person in cents: positive = others owe them */
export function balances(state: FlatState) {
  const bal = new Map(state.members.map((m) => [m.id, 0]))
  const add = (id: string, v: number) => bal.set(id, (bal.get(id) ?? 0) + v)
  for (const e of state.expenses) {
    if (e.kind === 'settle') {
      add(e.paidBy, e.amount)
      add(e.split[0], -e.amount)
      continue
    }
    if (!e.split.length) continue
    add(e.paidBy, e.amount)
    const share = Math.floor(e.amount / e.split.length)
    let rest = e.amount - share * e.split.length
    for (const id of e.split) {
      add(id, -(share + (rest > 0 ? 1 : 0)))
      rest--
    }
  }
  return bal
}

/** Fewest payments that square everyone up: [{from, to, amount}] */
export function settleUp(bal: Map<string, number>) {
  const debt = [...bal].filter(([, v]) => v < 0).map(([id, v]) => ({ id, v: -v })).sort((a, b) => b.v - a.v)
  const cred = [...bal].filter(([, v]) => v > 0).map(([id, v]) => ({ id, v })).sort((a, b) => b.v - a.v)
  const out: Array<{ from: string; to: string; amount: number }> = []
  let i = 0
  let j = 0
  while (i < debt.length && j < cred.length) {
    const amount = Math.min(debt[i].v, cred[j].v)
    if (amount > 0) out.push({ from: debt[i].id, to: cred[j].id, amount })
    debt[i].v -= amount
    cred[j].v -= amount
    if (!debt[i].v) i++
    if (!cred[j].v) j++
  }
  return out
}

export { itemTitle }
