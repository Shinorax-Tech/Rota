import { useMemo, useState } from 'react'
import { addWeeks, isSameWeek, startOfISOWeek } from 'date-fns'
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { AddTaskDrawer } from '@/components/app/add-task-drawer'
import { Headline, ScreenHeader } from '@/components/app/screen-header'
import { TaskRow } from '@/components/app/task-row'
import { SwapInbox } from '@/components/app/swap'
import { RemindersPrompt } from '@/components/app/reminders'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { isDone, itemsForWeek, weekLabel } from '@/lib/rotation'
import { useFlat } from '@/lib/store'

export function WeekScreen({ goTo }: { goTo?: (tab: number) => void }) {
  const { state, me, isAdmin, requests } = useFlat()
  const [weekStart, setWeekStart] = useState(() => startOfISOWeek(new Date()))
  const items = useMemo(() => itemsForWeek(state, weekStart), [state, weekStart])
  const mine = items.filter((i) => i.assignee === me?.id)
  const others = items.filter((i) => i.assignee !== me?.id)
  const doneCount = items.filter(isDone).length
  const isThisWeek = isSameWeek(weekStart, new Date(), { weekStartsOn: 1 })
  const myLeft = mine.filter((i) => !isDone(i)).length
  const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0

  return (
    <div className="flex flex-col gap-5">
      <ScreenHeader />

      {isThisWeek ? (
        myLeft === 0 ? (
          <Headline light="You’re all" bold="done this week" />
        ) : (
          <Headline light={`${myLeft} thing${myLeft > 1 ? 's' : ''}`} bold="left for you" />
        )
      ) : (
        <Headline light="Plan" bold="ahead" />
      )}

      <SwapInbox />

      {isAdmin && requests.length > 0 && (
        <button onClick={() => goTo?.(4)} className="blob blob-pink flex items-center justify-between rounded-[1.75rem] px-5 py-4 text-left">
          <span>
            <span className="block text-xs font-medium opacity-70">House</span>
            <span className="font-semibold">
              {requests.length} join request{requests.length > 1 ? 's' : ''} waiting
            </span>
          </span>
          <span className="grid size-10 place-items-center rounded-full bg-white/70">
            <ArrowUpRight className="size-5" />
          </span>
        </button>
      )}

      {/* Week switcher: round buttons around a pill */}
      <div className="flex items-center gap-2">
        <Button variant="outline" size="icon" className="size-11 shrink-0 " aria-label="Previous week" onClick={() => setWeekStart((w) => addWeeks(w, -1))}>
          <ChevronLeft className="size-5" />
        </Button>
        <button
          className={`flex h-11 flex-1 flex-col items-center justify-center rounded-full text-sm ${isThisWeek ? 'bg-primary text-primary-foreground' : 'bg-background ring-1 ring-border'}`}
          onClick={() => setWeekStart(startOfISOWeek(new Date()))}
        >
          <span className="font-semibold leading-tight">{weekLabel(weekStart)}</span>
          {!isThisWeek && <span className="text-[11px] leading-tight text-muted-foreground">Tap for this week</span>}
        </button>
        <Button variant="outline" size="icon" className="size-11 shrink-0 " aria-label="Next week" onClick={() => setWeekStart((w) => addWeeks(w, 1))}>
          <ChevronRight className="size-5" />
        </Button>
      </div>

      {/* Progress tile */}
      <div className="blob blob-lavender rounded-[1.75rem] p-5">
        <div className="flex items-end justify-between">
          <div>
            <span className="rounded-full bg-white/60 px-2.5 py-1 text-[11px] font-semibold">The flat this week</span>
            <p className="mt-3 text-3xl font-semibold">{pct}%</p>
            <p className="text-sm opacity-70">
              {doneCount} of {items.length} jobs done
            </p>
          </div>
          <div className="flex -space-x-2">
            {state.members.slice(0, 4).map((m) => (
              <span key={m.id} className="grid size-9 place-items-center rounded-full text-sm font-semibold text-white ring-2 ring-white/70" style={{ background: m.color }}>
                {m.avatarUrl ? <img src={m.avatarUrl} alt="" className="size-full rounded-full object-cover" /> : m.name[0]}
              </span>
            ))}
          </div>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/50">
          <div className="h-full rounded-full bg-[#17111f] transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-0">
          <CardTitle className="text-base">Your tasks</CardTitle>
          <Badge variant="secondary">
            {mine.filter(isDone).length}/{mine.length}
          </Badge>
        </CardHeader>
        <CardContent className="divide-y pt-2">
          {mine.length === 0 && <p className="py-4 text-sm text-muted-foreground">Nothing on your list this week.</p>}
          {mine.map((item) => (
            <TaskRow key={item.key} item={item} />
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-0">
          <CardTitle className="text-base">Housemates</CardTitle>
          <Badge variant="secondary">
            {others.filter(isDone).length}/{others.length}
          </Badge>
        </CardHeader>
        <CardContent className="divide-y pt-2">
          {others.length === 0 && <p className="py-4 text-sm text-muted-foreground">Nothing else this week.</p>}
          {others.map((item) => (
            <TaskRow key={item.key} item={item} />
          ))}
        </CardContent>
      </Card>

      <RemindersPrompt />

      <AddTaskDrawer defaultDate={isThisWeek ? new Date() : weekStart} />
    </div>
  )
}
