import { useFlat } from './store'
import { newId } from './supabase'
import { dayKey, type WeekItem } from './rotation'
import type { Chore, OneOffTask } from './types'

export function useActions() {
  const { put, remove, me } = useFlat()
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
    saveChore: (chore: Chore) => put('chores', chore),
    deleteChore: (id: string) => remove('chores', id),
    newId,
  }
}
