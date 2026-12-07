import { useFlat } from './store'
import { newId } from './supabase'
import { notify } from './push'
import { startOfISOWeek } from 'date-fns'
import { dayKey, isDone, itemsForWeek, type WeekItem } from './rotation'
import type { Chore, Expense, OneOffTask, ReactionItem, ShoppingItem, Swap } from './types'

export function useActions() {
  const { put, remove, me, apartment, state } = useFlat()
  const flat = apartment?.id ?? ''
  const myId = me?.id ?? ''
  return {
    async toggle(item: WeekItem, done: boolean) {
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
      // Ticked my last job of this week: tell the others (once, the sender double-checks)
      const week = startOfISOWeek(new Date())
      if (done && item.assignee === myId && item.date >= week) {
        const mine = itemsForWeek(state, week).filter((it) => it.assignee === myId && it.key !== item.key)
        if (mine.every(isDone)) notify({ kind: 'finished', flat, user: myId, week: dayKey(week) })
      }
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
    deleteTask: (id: string) => remove('tasks', id),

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
    toggleShopping: (item: ShoppingItem, done: boolean) =>
      put('shopping', done ? { ...item, done, doneBy: myId, doneAt: Date.now() } : { ...item, done, doneBy: undefined, doneAt: undefined }),
    removeShopping: (id: string) => remove('shopping', id),

    async addExpense(e: Omit<Expense, 'id' | 'at'>) {
      const id = newId()
      await put('expenses', { ...e, id, at: Date.now() })
      notify({ kind: 'expense', flat, id })
    },
    removeExpense: (id: string) => remove('expenses', id),
    saveChore: (chore: Chore) => put('chores', chore),
    deleteChore: (id: string) => remove('chores', id),
    newId,
  }
}
