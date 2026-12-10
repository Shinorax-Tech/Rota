import { useFlat } from './store'
import { newId } from './supabase'
import { notify } from './push'
import { startOfISOWeek } from 'date-fns'
import { dayKey, isDone, itemsForWeek, itemTitle, type WeekItem } from './rotation'
import { undoToast } from '@/components/ui/toast1'
import { choreDone, lightTick, weekDone } from './feedback'
import type { Chore, Expense, OneOffTask, ReactionItem, ShoppingItem, Swap } from './types'

export function useActions() {
  const { put, remove, me, apartment, state } = useFlat()
  const flat = apartment?.id ?? ''
  const myId = me?.id ?? ''
  return {
    async toggle(item: WeekItem, done: boolean) {
      // Last of my jobs this week?
      const week = startOfISOWeek(new Date())
      const lastOfWeek =
        done &&
        item.assignee === myId &&
        item.date >= week &&
        itemsForWeek(state, week)
          .filter((it) => it.assignee === myId && it.key !== item.key)
          .every(isDone)
      // Buzz and ding straight away, while it still counts as part of the tap
      if (done) (lastOfWeek ? weekDone : choreDone)()
      if (item.kind === 'chore') {
        const id = item.key
        if (done) {
          const weekKey = id.slice(item.chore.id.length + 1)
          await put('completions', { id, choreId: item.chore.id, weekKey, doneBy: myId, doneAt: Date.now() })
        } else {
          await remove('completions', id)
        }
      } else {
        const t = item.task
        await put('tasks', done ? { ...t, done, doneBy: myId, doneAt: Date.now() } : { ...t, done, doneBy: '', doneAt: 0 })
      }
      if (done)
        undoToast(`Ticked ${itemTitle(item)}`, () =>
          void (item.kind === 'chore' ? remove('completions', item.key) : put('tasks', item.task)),
        )
      // Ticked my last job of this week: tell the others (once, the sender double-checks)
      if (lastOfWeek) notify({ kind: 'finished', flat, user: myId, week: dayKey(week) })
    },
    async addTask(input: { title: string; date: Date; assignee: string }) {
      const task: OneOffTask = {
        id: newId(),
        title: input.title.trim(),
        date: dayKey(input.date),
        assignee: input.assignee,
        done: false,
        createdBy: myId,
        createdAt: Date.now(),
      }
      await put('tasks', task)
    },

    /** Ask a flatmate to take my chore this week */
    async askSwap(item: Extract<WeekItem, { kind: 'chore' }>, to: string) {
      const weekKey = item.key.slice(item.chore.id.length + 1)
      const swap: Swap = {
        id: `${item.chore.id}_${weekKey}_${myId}`,
        choreId: item.chore.id,
        choreTitle: item.chore.title,
        weekKey,
        from: myId,
        to,
        status: 'pending',
        createdAt: Date.now(),
      }
      await put('swaps', swap)
      notify({ kind: 'swap', flat, id: swap.id })
    },
    async answerSwap(swap: Swap, accept: boolean) {
      await put('swaps', { ...swap, status: accept ? 'accepted' : 'declined', answeredAt: Date.now() })
      notify({ kind: 'swap', flat, id: swap.id })
    },
    cancelSwap: (swap: Swap) => remove('swaps', swap.id),

    async toggleReaction(targetId: string, emoji: string, on: boolean) {
      const id = `${targetId}_${myId}_${emoji}`
      if (on) {
        await put('reactions', { id, targetId, userId: myId, emoji, at: Date.now() } satisfies ReactionItem)
        notify({ kind: 'reaction', flat, id })
      } else await remove('reactions', id)
    },

    async addShopping(label: string) {
      const item: ShoppingItem = { id: newId(), label: label.trim().slice(0, 60), addedBy: myId, addedAt: Date.now(), done: false }
      await put('shopping', item)
      notify({ kind: 'shopping', flat, id: item.id })
    },
    toggleShopping: (item: ShoppingItem, done: boolean) => {
      if (done) lightTick()
      return put('shopping', done ? { ...item, done, doneBy: myId, doneAt: Date.now() } : { ...item, done, doneBy: undefined, doneAt: undefined })
    },
    /** Removes shopping items, with one Undo for all of them */
    async removeShopping(items: ShoppingItem[]) {
      if (!items.length) return
      await Promise.all(items.map((i) => remove('shopping', i.id)))
      undoToast(items.length === 1 ? `Removed ${items[0].label}` : `Cleared ${items.length} items`, () =>
        items.forEach((i) => void put('shopping', i)),
      )
    },

    async addExpense(e: Omit<Expense, 'id' | 'at'>) {
      const id = newId()
      await put('expenses', { ...e, id, at: Date.now(), addedBy: myId })
      notify({ kind: 'expense', flat, id })
    },
    async removeExpense(e: Expense) {
      await remove('expenses', e.id)
      undoToast(`Deleted ${e.title}`, () => void put('expenses', e))
    },
    saveChore: (chore: Chore) => put('chores', chore),
    async deleteChore(chore: Chore) {
      await remove('chores', chore.id)
      undoToast(`Deleted ${chore.title}`, () => void put('chores', chore))
    },
    newId,
  }
}
