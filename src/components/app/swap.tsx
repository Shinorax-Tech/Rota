import { useState } from 'react'
import { formatDistanceToNowStrict, parseISO } from 'date-fns'
import { ArrowLeftRight } from 'lucide-react'
import Alert02 from '@/components/ui/alert-2'
import { MemberAvatar } from '@/components/app/member-avatar'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { MessageLoading } from '@/components/ui/message-loading'
import { useActions } from '@/lib/actions'
import { keyedByDay, weekKeyOf, type WeekItem } from '@/lib/rotation'
import { useFlat } from '@/lib/store'
import type { Chore, Swap } from '@/lib/types'

type ChoreItem = Extract<WeekItem, { kind: 'chore' }>

/** Swap requests waiting for me, plus answers to mine from the last two days */
export function SwapInbox() {
  const { state, me } = useFlat()
  const { answerSwap, cancelSwap } = useActions()
  const [busy, setBusy] = useState<string | null>(null)
  const thisWeek = weekKeyOf(new Date())
  const person = (id: string) => state.members.find((m) => m.id === id)
  const forMe = state.swaps.filter((s) => s.to === me?.id && s.status === 'pending' && s.weekKey >= thisWeek)
  const answered = state.swaps.filter((s) => s.from === me?.id && s.status === 'declined' && Date.now() - (s.answeredAt ?? 0) < 2 * 86400000)
  if (!forMe.length && !answered.length) return null

  const act = async (s: Swap, fn: () => Promise<void>) => {
    setBusy(s.id)
    await fn()
    setBusy(null)
  }

  return (
    <div className="flex flex-col gap-2">
      {forMe.map((s) => {
        const from = person(s.from)
        return (
          <Alert02
            key={s.id}
            person={from}
            title={`Swap: ${s.choreTitle}`}
            text={
              <>
                <span className="font-medium text-[#1c1626]">{from?.name ?? 'A flatmate'}</span> asks you to take it {swapWhen(s, thisWeek, state.chores)}
              </>
            }
            meta={`Asked ${formatDistanceToNowStrict(s.createdAt, { addSuffix: true })}`}
            busy={busy === s.id}
            acceptLabel={`Take ${s.choreTitle}`}
            declineLabel="Say no"
            onAccept={() => void act(s, () => answerSwap(s, true))}
            onDecline={() => void act(s, () => answerSwap(s, false))}
          />
        )
      })}
      {answered.map((s) => (
        <Alert02
          key={s.id}
          person={person(s.to)}
          title={`${person(s.to)?.name ?? 'They'} can’t take ${s.choreTitle}`}
          text="It stays with you this time. Ask someone else?"
          busy={busy === s.id}
          declineLabel="Dismiss"
          onDecline={() => void act(s, () => cancelSwap(s))}
        />
      ))}
    </div>
  )
}

/** Small round button on my own chore rows */
export function SwapButton({ item }: { item: ChoreItem }) {
  const { state, me } = useFlat()
  const [open, setOpen] = useState(false)
  const weekKey = item.key.slice(item.chore.id.length + 1)
  const pending = state.swaps.find((s) => s.choreId === item.chore.id && s.weekKey === weekKey && s.from === me?.id && s.status === 'pending')
  const waitingOn = pending && state.members.find((m) => m.id === pending.to)
  return (
    <>
      <Button
        variant="outline"
        size="icon"
        className={`size-9 shrink-0 rounded-full ${pending ? 'border-[#ffc94d] bg-[#fff3c4]' : ''}`}
        aria-label={pending ? `Waiting for ${waitingOn?.name}` : `Ask someone to take ${item.chore.title}`}
        onClick={() => setOpen(true)}
      >
        <ArrowLeftRight className="size-4" />
      </Button>
      <SwapDrawer item={item} open={open} onOpenChange={setOpen} pending={pending} />
    </>
  )
}

function SwapDrawer({ item, open, onOpenChange, pending }: { item: ChoreItem; open: boolean; onOpenChange: (o: boolean) => void; pending?: Swap }) {
  const { state, me } = useFlat()
  const { askSwap, cancelSwap } = useActions()
  const [busy, setBusy] = useState(false)
  const others = state.members.filter((m) => m.id !== me?.id && !m.away)
  const waitingOn = pending && state.members.find((m) => m.id === pending.to)

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    await fn()
    setBusy(false)
    onOpenChange(false)
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <div className="mx-auto w-full max-w-md">
          <DrawerHeader>
            <DrawerTitle>Swap {item.chore.title}</DrawerTitle>
            <DrawerDescription>
              {pending
                ? `You asked ${waitingOn?.name ?? 'a flatmate'}. They’ll get a notification to accept or decline.`
                : 'Ask a flatmate to take it this week. The rota carries on as normal afterwards.'}
            </DrawerDescription>
          </DrawerHeader>
          <div className="flex flex-col gap-2 px-4">
            {busy && (
              <div className="flex justify-center py-4">
                <MessageLoading />
              </div>
            )}
            {!busy && !pending && others.length === 0 && <p className="py-4 text-sm text-muted-foreground">Nobody else is doing chores this week.</p>}
            {!busy &&
              !pending &&
              others.map((m) => (
                <button
                  key={m.id}
                  onClick={() => void run(() => askSwap(item, m.id))}
                  className="flex items-center gap-3 rounded-2xl border bg-background px-3 py-3 text-left transition-colors active:bg-muted"
                >
                  <MemberAvatar member={m} />
                  <span className="flex-1 font-medium">Ask {m.name}</span>
                  <ArrowLeftRight className="size-4 text-muted-foreground" />
                </button>
              ))}
          </div>
          <DrawerFooter>
            {pending && !busy && (
              <Button variant="outline" size="lg" onClick={() => void run(() => cancelSwap(pending))}>
                Cancel the request
              </Button>
            )}
          </DrawerFooter>
        </div>
      </DrawerContent>
    </Drawer>
  )
}

/** "this week", "the week of 14 Dec", or "on Sat 12 Dec" for chores that come every few days */
function swapWhen(s: Swap, thisWeek: string, chores: Chore[]) {
  const chore = chores.find((c) => c.id === s.choreId)
  const date = parseISO(s.weekKey)
  if (chore && keyedByDay(chore)) return `on ${date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`
  return s.weekKey === thisWeek ? 'this week' : `the week of ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
}
