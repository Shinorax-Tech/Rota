import { useMemo, useState } from 'react'
import { addWeeks, endOfMonth, format, isSameDay, startOfDay, startOfISOWeek, startOfMonth } from 'date-fns'
import { Bath, CalendarDays, CircleCheck, CookingPot, ListTodo, Repeat, ShoppingBasket, SprayCan, Trash2, WashingMachine, Wind } from 'lucide-react'
import { AddTaskDrawer } from '@/components/app/add-task-drawer'
import { Headline, ScreenHeader } from '@/components/app/screen-header'
import { TaskRow } from '@/components/app/task-row'
import PremiumCalendar, { type CueDayInfo } from '@/components/cue-cell-to-card-calendar-expansion'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { dayKey, isDone, itemsForWeek, itemTitle, type WeekItem } from '@/lib/rotation'
import { useFlat } from '@/lib/store'

export function CalendarScreen() {
  const { state, me } = useFlat()
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [selected, setSelected] = useState<Date>(() => new Date())

  // Every chore occurrence and task in the visible month (plus spill-over weeks)
  const items = useMemo(() => {
    const out: WeekItem[] = []
    const last = addWeeks(endOfMonth(month), 1)
    for (let w = startOfISOWeek(month); w <= last; w = addWeeks(w, 1)) out.push(...itemsForWeek(state, w))
    return out
  }, [state, month])

  const byDay = useMemo(() => {
    const map = new Map<string, WeekItem[]>()
    for (const i of items) {
      const k = dayKey(i.date)
      map.set(k, [...(map.get(k) ?? []), i])
    }
    return map
  }, [items])

  const info = (d: Date): CueDayInfo | undefined => {
    const list = byDay.get(dayKey(d))
    if (!list?.length) return undefined
    const open = list.filter((i) => !isDone(i))
    const first = open[0] ?? list[0]
    return {
      icon: open.length === 0 ? <CircleCheck strokeWidth={1.6} /> : <ItemIcon item={first} />,
      dot: open.some((i) => i.assignee === me?.id) ? 'amber' : 'lavender',
    }
  }

  // Next unfinished job of yours from today on (looks 6 weeks ahead)
  const nextUp = useMemo(() => {
    const from = startOfDay(new Date())
    for (let w = startOfISOWeek(from), n = 0; n < 6; w = addWeeks(w, 1), n++) {
      const hit = itemsForWeek(state, w)
        .filter((i) => i.assignee === me?.id && !isDone(i) && i.date >= from)
        .sort((a, b) => +a.date - +b.date)[0]
      if (hit) return hit
    }
    return undefined
  }, [state, me])

  const dayItems = byDay.get(dayKey(selected)) ?? []

  return (
    <div className="flex flex-col gap-5">
      <ScreenHeader />
      <Headline light="Plan the" bold="month ahead" />

      <PremiumCalendar
        month={month}
        onMonthChange={setMonth}
        info={info}
        onSelect={setSelected}
        renderCard={(d) => {
          const list = byDay.get(dayKey(d)) ?? []
          const open = list.filter((i) => !isDone(i))
          return {
            icon: list.length ? <ItemIcon item={open[0] ?? list[0]} /> : <CalendarDays strokeWidth={1.6} />,
            title: (
              <>
                <span className="font-light">{format(d, 'EEEE')}</span> <span className="font-semibold">{format(d, 'd MMMM')}</span>
              </>
            ),
            body:
              list.length === 0 ? (
                <p className="py-3">Nothing planned. Enjoy the day.</p>
              ) : (
                <div className="divide-y">
                  {list.map((item) => (
                    <TaskRow key={item.key} item={item} showDay={false} />
                  ))}
                </div>
              ),
          }
        }}
      />

      {/* Gradient "next up" card under the grid */}
      <div className="blob blob-sun rounded-[1.75rem] p-5">
        <span className="rounded-full bg-white/60 px-2.5 py-1 text-[11px] font-semibold">Next up for you</span>
        {nextUp ? (
          <>
            <p className="mt-3 text-2xl leading-tight font-semibold">{itemTitle(nextUp)}</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm opacity-70">
              {nextUp.kind === 'chore' ? <Repeat className="size-4" /> : <CalendarDays className="size-4" />}
              {isSameDay(nextUp.date, new Date()) ? 'Today' : format(nextUp.date, 'EEEE d MMMM')}
            </p>
          </>
        ) : (
          <p className="mt-3 text-2xl leading-tight font-semibold">You’re free for weeks</p>
        )}
      </div>

      <Card>
        <CardHeader className="pb-0">
          <CardTitle className="text-base">
            <span className="font-light">{format(selected, 'EEEE')}</span> {format(selected, 'd MMMM')}
          </CardTitle>
        </CardHeader>
        <CardContent className="divide-y pt-2">
          {dayItems.length === 0 && <p className="py-4 text-sm text-muted-foreground">Nothing planned. Enjoy the day.</p>}
          {dayItems.map((item) => (
            <TaskRow key={item.key} item={item} showDay={false} />
          ))}
        </CardContent>
      </Card>
      <AddTaskDrawer defaultDate={selected} />
    </div>
  )
}

/** A small icon for a job, picked from words in its title */
function ItemIcon({ item }: { item: WeekItem }) {
  const t = itemTitle(item).toLowerCase()
  const p = { strokeWidth: 1.6 }
  if (/kitchen|dish|cook|fridge|oven/.test(t)) return <CookingPot {...p} />
  if (/bath|toilet|shower/.test(t)) return <Bath {...p} />
  if (/trash|bin|recycl|garbage|rubbish/.test(t)) return <Trash2 {...p} />
  if (/vacuum|mop|hall|floor|sweep/.test(t)) return <Wind {...p} />
  if (/laundry|wash|towel/.test(t)) return <WashingMachine {...p} />
  if (/buy|shop|groceries/.test(t)) return <ShoppingBasket {...p} />
  return item.kind === 'chore' ? <SprayCan {...p} /> : <ListTodo {...p} />
}
