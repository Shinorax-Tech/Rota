import { format } from 'date-fns'
import { Repeat } from 'lucide-react'
import { TaskCheckbox } from '@/components/task-checkbox'
import { SwapButton } from '@/components/app/swap'
import { useActions } from '@/lib/actions'
import { isDone, itemTitle, weekKeyOf, type WeekItem } from '@/lib/rotation'
import { useFlat } from '@/lib/store'

/** One chore or task as a 21st TaskCheckbox row, with who/when underneath */
export function TaskRow({ item, showDay = true }: { item: WeekItem; showDay?: boolean }) {
  const { state, me } = useFlat()
  const { toggle } = useActions()
  const who = state.members.find((m) => m.id === item.assignee)
  const doneById = item.kind === 'chore' ? item.completion?.doneBy : item.task.doneBy
  const doneBy = state.members.find((m) => m.id === doneById)
  const done = isDone(item)
  const swappedFrom = item.kind === 'chore' && item.swap ? state.members.find((m) => m.id === item.rotaAssignee) : undefined
  const canSwap =
    item.kind === 'chore' && !done && item.assignee === me?.id && !item.swap && item.key.slice(item.chore.id.length + 1) >= weekKeyOf(new Date())

  const row = (
    <TaskCheckbox
      size="lg"
      checked={done}
      onCheckedChange={(next) => void toggle(item, next)}
      label={itemTitle(item)}
      description={
        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          {item.kind === 'chore' && <Repeat aria-label="Weekly" className="size-3.5" />}
          {showDay && <span>{format(item.date, 'EEE d MMM')}</span>}
          {showDay && <span aria-hidden>·</span>}
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full" style={{ background: who?.color ?? '#a3a3a3' }} />
            {who?.name ?? 'Nobody (everyone on a break)'}
          </span>
          {swappedFrom && <span>· swapped from {swappedFrom.name}</span>}
          {done && doneBy && doneBy.id !== who?.id && <span>· done by {doneBy.name}</span>}
        </span>
      }
      className="py-3"
    />
  )
  if (!canSwap || item.kind !== 'chore') return row
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">{row}</div>
      <SwapButton item={item} />
    </div>
  )
}
