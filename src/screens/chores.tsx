import { useState } from 'react'
import { addDays, format, startOfISOWeek } from 'date-fns'
import { ArrowDown, ArrowUp, ArrowUpRight, Plus, Repeat } from 'lucide-react'
import { Headline, ScreenHeader } from '@/components/app/screen-header'
import { MemberAvatar } from '@/components/app/member-avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useActions } from '@/lib/actions'
import { acceptedSwap, activeRotation, assigneeFor, nextDueWeek, REPEAT_LABEL, turnIn, WEEKDAYS, weekKeyOf } from '@/lib/rotation'
import { useFlat } from '@/lib/store'
import type { Chore, Repeat as RepeatKind } from '@/lib/types'

export function ChoresScreen() {
  const { state } = useFlat()
  const [editing, setEditing] = useState<Chore | null>(null)
  const thisWeek = startOfISOWeek(new Date())
  const name = (id?: string) => state.members.find((m) => m.id === id)?.name ?? '—'
  const chores = [...state.chores].sort((a, b) => a.createdAt - b.createdAt)

  const blank = (): Chore => ({
    id: '',
    title: '',
    dueWeekday: 6,
    rotation: state.members.map((m) => m.id),
    anchorWeek: weekKeyOf(new Date()),
    repeat: 'weekly',
    createdAt: Date.now(),
  })

  const BLOBS = ['blob-lavender', 'blob-pink', 'blob-sun', 'blob-mint']

  return (
    <div className="flex flex-col gap-5">
      <ScreenHeader />
      <div>
        <Headline light="House" bold="chores" />
        <p className="mt-2 text-sm text-muted-foreground">They come round every week, every 2 weeks or once a month, and move to the next person each time.</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {chores.map((chore, idx) => {
          const repeat = chore.repeat ?? 'weekly'
          const dueNow = turnIn(chore, thisWeek) !== null
          const rotaNow = assigneeFor(chore, state.members, thisWeek)
          const now = acceptedSwap(state, chore.id, weekKeyOf(thisWeek), rotaNow)?.to ?? rotaNow
          const nextWeek = nextDueWeek(chore, thisWeek, dueNow)
          const next = assigneeFor(chore, state.members, nextWeek)
          const nextDate = format(addDays(nextWeek, chore.dueWeekday - 1), 'd MMM')
          const people = activeRotation(chore, state.members)
          return (
            <button
              key={chore.id}
              onClick={() => setEditing(chore)}
              className={`blob ${BLOBS[idx % BLOBS.length]} flex min-h-44 flex-col rounded-[1.75rem] p-4 text-left transition-transform active:scale-[0.98]`}
            >
              <div className="flex w-full items-start justify-between gap-2">
                <span className="rounded-full bg-white/60 px-2.5 py-1 text-[11px] font-semibold">
                  {WEEKDAYS[chore.dueWeekday - 1].slice(0, 3)}
                  {repeat !== 'weekly' && <span className="font-normal opacity-70"> · {repeat === 'monthly' ? 'Monthly' : '2 wks'}</span>}
                </span>
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#17111f] text-white">
                  <ArrowUpRight className="size-4" />
                </span>
              </div>
              <p className="mt-3 line-clamp-2 text-lg leading-tight font-semibold">{chore.title}</p>
              <p className="mt-1 text-xs opacity-70">
                {dueNow ? (
                  <>
                    <span className="font-semibold">{name(now)}</span> now, then {name(next)}
                    {repeat !== 'weekly' && ` on ${nextDate}`}
                  </>
                ) : (
                  <>
                    Next: <span className="font-semibold">{name(next)}</span> on {nextDate}
                  </>
                )}
              </p>
              <div className="mt-auto flex items-center justify-between pt-3">
                <div className="flex -space-x-2">
                  {chore.rotation.filter((id) => state.members.some((x) => x.id === id)).map((id) => {
                    const m = state.members.find((x) => x.id === id)
                    return <MemberAvatar key={id} member={m} className={`size-7 ring-2 ring-white/70 ${m?.away ? 'opacity-30' : ''}`} />
                  })}
                </div>
                <span className="flex items-center gap-1 text-[11px] opacity-70">
                  <Repeat className="size-3" /> {people.length}
                </span>
              </div>
            </button>
          )
        })}

        <button
          onClick={() => setEditing(blank())}
          className="flex min-h-44 flex-col items-center justify-center gap-2 rounded-[1.75rem] border border-dashed border-border text-sm text-muted-foreground transition-colors active:bg-muted"
        >
          <span className="grid size-11 place-items-center rounded-full bg-muted ring-1 ring-border">
            <Plus className="size-5 text-foreground" />
          </span>
          New chore
        </button>
      </div>

      <ChoreDrawer chore={editing} onClose={() => setEditing(null)} />
    </div>
  )
}

function ChoreDrawer({ chore, onClose }: { chore: Chore | null; onClose: () => void }) {
  return (
    <Drawer open={!!chore} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>{chore && <ChoreForm key={chore.id || 'new'} initial={chore} onClose={onClose} />}</DrawerContent>
    </Drawer>
  )
}

function ChoreForm({ initial, onClose }: { initial: Chore; onClose: () => void }) {
  const { state } = useFlat()
  const { saveChore, deleteChore, newId } = useActions()
  const thisWeek = startOfISOWeek(new Date())
  // Show the rotation starting from whoever has it next (this week for weekly chores), so "top = next turn"
  const current = assigneeFor(initial, state.members, nextDueWeek(initial, thisWeek))
  const startAt = Math.max(0, initial.rotation.indexOf(current ?? ''))
  const isMember = (id: string) => state.members.some((m) => m.id === id)
  const ordered = [...initial.rotation.slice(startAt), ...initial.rotation.slice(0, startAt)].filter(isMember)
  const missing = state.members.map((m) => m.id).filter((id) => !ordered.includes(id))

  const [title, setTitle] = useState(initial.title)
  const [day, setDay] = useState(String(initial.dueWeekday))
  const [repeat, setRepeat] = useState<RepeatKind>(initial.repeat ?? 'weekly')
  const [order, setOrder] = useState<string[]>([...ordered, ...missing])
  const [included, setIncluded] = useState<Set<string>>(new Set(initial.id ? initial.rotation.filter(isMember) : order))

  const move = (i: number, d: -1 | 1) =>
    setOrder((o) => {
      const n = [...o]
      ;[n[i], n[i + d]] = [n[i + d], n[i]]
      return n
    })

  const rotation = order.filter((id) => included.has(id))
  const canSave = title.trim() && rotation.length > 0

  const save = async () => {
    if (!canSave) return
    await saveChore({
      ...initial,
      id: initial.id || newId(),
      title: title.trim(),
      dueWeekday: Number(day),
      rotation,
      repeat,
      // Re-anchor: the first person in the list has the next turn. Keep the dates of a
      // chore that already came every 2 weeks or monthly; otherwise count from this week.
      anchorWeek:
        initial.id && repeat === (initial.repeat ?? 'weekly') && Number(day) === initial.dueWeekday
          ? weekKeyOf(nextDueWeek(initial, thisWeek))
          : weekKeyOf(thisWeek),
    })
    onClose()
  }

  return (
    <div className="mx-auto w-full max-w-md overflow-y-auto">
      <DrawerHeader>
        <DrawerTitle>{initial.id ? 'Edit chore' : 'New chore'}</DrawerTitle>
        <DrawerDescription>The person at the top does it next. Then it moves down the list each time it comes round.</DrawerDescription>
      </DrawerHeader>
      <div className="flex flex-col gap-4 px-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="chore-title">Chore</Label>
          <Input id="chore-title" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Clean the kitchen" className="h-12 text-base" />
        </div>
        <div className="flex flex-col gap-2">
          <Label>How often</Label>
          <Select value={repeat} onValueChange={(v) => setRepeat(v as RepeatKind)}>
            <SelectTrigger className="h-12 text-base">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(REPEAT_LABEL) as RepeatKind[]).map((k) => (
                <SelectItem key={k} value={k}>
                  {REPEAT_LABEL[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {repeat === 'monthly' && <p className="text-xs text-muted-foreground">Due on the first {WEEKDAYS[Number(day) - 1]} of each month.</p>}
        </div>
        <div className="flex flex-col gap-2">
          <Label>Due on</Label>
          <Select value={day} onValueChange={setDay}>
            <SelectTrigger className="h-12 text-base">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {WEEKDAYS.map((d, i) => (
                <SelectItem key={d} value={String(i + 1)}>
                  {d}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label>Rotation order</Label>
          <ul className="flex flex-col divide-y rounded-lg border">
            {order.map((id, i) => {
              const m = state.members.find((x) => x.id === id)
              const on = included.has(id)
              return (
                <li key={id} className="flex items-center gap-3 p-2 pl-3">
                  <Checkbox
                    checked={on}
                    aria-label={`Include ${m?.name}`}
                    onCheckedChange={(v) =>
                      setIncluded((s) => {
                        const n = new Set(s)
                        if (v) n.add(id)
                        else n.delete(id)
                        return n
                      })
                    }
                  />
                  <MemberAvatar member={m} className="size-8" />
                  <span className={on ? 'flex-1 font-medium' : 'flex-1 text-muted-foreground line-through'}>{m?.name}</span>
                  {m?.away && <Badge variant="outline">On a break</Badge>}
                  <Button variant="ghost" size="icon" disabled={i === 0} aria-label="Move up" onClick={() => move(i, -1)}>
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button variant="ghost" size="icon" disabled={i === order.length - 1} aria-label="Move down" onClick={() => move(i, 1)}>
                    <ArrowDown className="size-4" />
                  </Button>
                </li>
              )
            })}
          </ul>
          <p className="text-xs text-muted-foreground">Untick someone to leave them out of this chore. People on a break (switched off in Who’s home) are skipped automatically.</p>
        </div>
      </div>
      <DrawerFooter>
        <Button size="lg" onClick={() => void save()} disabled={!canSave}>
          Save
        </Button>
        {initial.id && (
          <Button
            variant="ghost"
            className="text-destructive"
            onClick={() => {
              void deleteChore(initial)
              onClose()
            }}
          >
            Delete chore
          </Button>
        )}
      </DrawerFooter>
    </div>
  )
}
