import { useMemo, useState } from 'react'
import { formatDistanceToNowStrict } from 'date-fns'
import { motion } from 'motion/react'
import { Flame, Paperclip, Plus, ShoppingBasket, Trash2 } from 'lucide-react'
import HabitChecklist, { type Habit } from '@/components/habit-checklist'
import { Reactions, emojiIcon, type Reaction, type ReactionOption } from '@/components/reactions'
import { StreakBadge } from '@/components/streak-badge'
import { Headline, ScreenHeader } from '@/components/app/screen-header'
import { MemberAvatar } from '@/components/app/member-avatar'
import { Button } from '@/components/ui/button'
import { PaymentSummaryCard } from '@/components/ui/card-3'
import { Checkbox } from '@/components/ui/checkbox'
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { FinancialScore } from '@/components/ui/financial-score-cards'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useActions } from '@/lib/actions'
import type { ReceiptGuess } from '@/lib/ocr'
import { activity, balances, houseScore, settleUp, weeklyStreak } from '@/lib/stats'
import { useFlat } from '@/lib/store'
import type { Expense, ExpenseFile } from '@/lib/types'
import { ReceiptPicker } from '@/components/app/expense-files'
import { deleteReceipts } from '@/lib/receipts'

const SEGMENTS = ['Feed', 'Shopping', 'Money'] as const
type Segment = (typeof SEGMENTS)[number]

const ago = (t: number) =>
  Date.now() - t < 60000
    ? 'now'
    : formatDistanceToNowStrict(t)
        .replace(/ seconds?/, 's')
        .replace(/ minutes?/, 'm')
        .replace(/ hours?/, 'h')
        .replace(/ days?/, 'd')
        .replace(/ months?/, 'mo')
/** "12,50", "12.50", "1.234,56" and "1,234.56" all work: the last separator is the decimal one */
function parseCents(raw: string) {
  const s = raw.trim()
  const last = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'))
  const decimals = last >= 0 && s.length - last - 1 <= 2 ? s.slice(last + 1) : ''
  const whole = (decimals || last === s.length - 1 ? s.slice(0, last) : s).replace(/[.,]/g, '')
  return Math.round(Number(`${whole || '0'}.${decimals || '0'}`) * 100)
}
const euro = (cents: number) => (cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })

export function TogetherScreen() {
  const [segment, setSegment] = useState<Segment>('Feed')
  return (
    <div className="flex flex-col gap-5">
      <ScreenHeader />
      <Headline light="Living" bold="together" />

      {/* Segmented control, same spring pill as the 21st settings switches */}
      <div role="tablist" className="relative flex rounded-full bg-white p-1 ring-1 ring-border dark:bg-card">
        {SEGMENTS.map((s) => (
          <button
            key={s}
            role="tab"
            aria-selected={segment === s}
            onClick={() => setSegment(s)}
            className={`relative z-10 h-10 flex-1 rounded-full text-sm font-semibold transition-colors ${segment === s ? 'text-white dark:text-[#150f1f]' : 'text-muted-foreground'}`}
          >
            {segment === s && (
              <motion.span layoutId="together-pill" transition={{ type: 'spring', stiffness: 500, damping: 36 }} className="absolute inset-0 -z-10 rounded-full bg-[#1c1626] dark:bg-[#c4b5fd]" />
            )}
            {s}
          </button>
        ))}
      </div>

      {segment === 'Feed' && <Feed />}
      {segment === 'Shopping' && <Shopping />}
      {segment === 'Money' && <Money />}
    </div>
  )
}

// ── Feed: house score, streaks, activity with reactions ────────────────────

const EMOJIS = ['👏', '🙌', '❤️', '🔥', '😂', '🎉']
const REACTION_OPTIONS: ReactionOption[] = EMOJIS.map((e, i) => ({ id: e, label: ['Clap', 'High five', 'Love', 'On fire', 'Haha', 'Party'][i], icon: emojiIcon(e) }))

function Feed() {
  const { state, me } = useFlat()
  const { toggleReaction } = useActions()
  const score = useMemo(() => houseScore(state), [state])
  const events = useMemo(() => activity(state), [state])
  const streaks = useMemo(() => state.members.map((m) => ({ m, n: weeklyStreak(state, m.id) })), [state])
  const person = (id: string) => state.members.find((m) => m.id === id)

  const reactionsFor = (targetId: string): Reaction[] =>
    EMOJIS.map((e) => {
      const rs = state.reactions.filter((r) => r.targetId === targetId && r.emoji === e)
      return { id: e, count: rs.length, reacted: rs.some((r) => r.userId === me?.id) }
    }).filter((r) => r.count > 0)

  return (
    <>
      <FinancialScore
        title="House score · this week"
        score={score?.score ?? null}
        strengthLabels={{ weak: 'Getting there', moderate: 'Cosy', strong: 'Sparkling' }}
        description={
          score
            ? `${score.done} of ${score.due} job${score.due === 1 ? "" : "s"} done so far this week. It starts fresh every Monday.`
            : 'Nothing due yet this week. Your house score shows up once jobs are due.'
        }
      />

      <div>
        <p className="mb-2 px-1 text-sm font-semibold">Streaks</p>
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
          {streaks.map(({ m, n }) => (
            <StreakBadge
              key={m.id}
              size="sm"
              length={n}
              frequency="weekly"
              subtitle={m.id === me?.id ? 'You' : m.name}
              icon={
                <span className="relative">
                  <Flame className={`size-10 ${n > 0 ? 'fill-[#ffc94d] text-[#f28c0f]' : 'text-zinc-300 dark:text-zinc-600'}`} aria-hidden="true" />
                  <MemberAvatar member={m} className="absolute -right-2 -bottom-1 size-6 ring-2 ring-white dark:ring-card" />
                </span>
              }
              className="shrink-0 rounded-[1.5rem] border-0 bg-white ring-1 ring-border dark:bg-card"
            />
          ))}
        </div>
        <p className="mt-2 px-1 text-xs text-muted-foreground">Weeks in a row with all your own jobs done. Weeks on a break don’t count against it.</p>
      </div>

      <div className="rounded-[1.75rem] bg-white p-4 ring-1 ring-border dark:bg-card">
        <p className="px-1 pb-2 text-sm font-semibold">What’s been happening</p>
        {events.length === 0 && <p className="px-1 py-6 text-sm text-muted-foreground">Nothing yet. Tick a chore and it shows up here.</p>}
        <ul className="flex flex-col divide-y">
          {events.map((e) => {
            const who = person(e.who)
            return (
              <li key={e.id} className="flex gap-3 px-1 py-3">
                <MemberAvatar member={who} className="size-9 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm leading-snug">
                    <span className="font-semibold">{e.who === me?.id ? 'You' : (who?.name ?? 'Someone')}</span> {e.text}
                    <span className="text-muted-foreground"> · {ago(e.at)}</span>
                  </p>
                  <Reactions
                    className="mt-2"
                    label={`Reactions to ${who?.name ?? 'this'}`}
                    options={REACTION_OPTIONS}
                    value={reactionsFor(e.id)}
                    onValueChange={(_, change) => void toggleReaction(e.id, change.id, change.reacted)}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}

// ── Shopping list ──────────────────────────────────────────────────────────

const CHIPS = ['Milk', 'Bread', 'Eggs', 'Toilet paper', 'Dish soap', 'Bin bags', 'Coffee', 'Rice', 'Pasta', 'Sponges']
const TONES: Habit['tone'][] = ['violet', 'amber', 'rose', 'emerald', 'sky']

function Shopping() {
  const { state, me } = useFlat()
  const { addShopping, toggleShopping, removeShopping } = useActions()
  const name = (id?: string) => (id === me?.id ? 'you' : (state.members.find((m) => m.id === id)?.name ?? 'someone'))
  const items = [...state.shopping].sort((a, b) => b.addedAt - a.addedAt)
  const habits: Habit[] = items.map((s, i) => ({
    id: s.id,
    label: s.label,
    meta: s.done ? `Bought by ${name(s.doneBy)} · ${ago(s.doneAt ?? s.addedAt)}` : `Added by ${name(s.addedBy)} · ${ago(s.addedAt)}`,
    icon: ShoppingBasket,
    tone: TONES[i % TONES.length],
    done: s.done,
  }))
  const toBuy = items.filter((s) => !s.done).length

  return (
    <HabitChecklist
      title="Shopping list"
      dateLabel="Shared with the flat"
      badge={toBuy ? `${toBuy} to buy` : 'All stocked'}
      habits={habits}
      chips={CHIPS}
      placeholder="Add an item"
      emptyText="The list is empty. Tap a chip or type something."
      onAdd={(label) => void addShopping(label)}
      onToggle={(id, done) => {
        const item = state.shopping.find((s) => s.id === id)
        if (item) void toggleShopping(item, done)
      }}
      onClearDone={() => void removeShopping(items.filter((s) => s.done))}
    />
  )
}

// ── Money: who owes whom, kept simple ──────────────────────────────────────

function Money() {
  const { state, me } = useFlat()
  const { addExpense, removeExpense } = useActions()
  const [adding, setAdding] = useState(false)
  const [settling, setSettling] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const bal = useMemo(() => balances(state), [state])
  const plan = useMemo(() => settleUp(bal), [bal])
  const mine = bal.get(me?.id ?? '') ?? 0
  const person = (id: string) => state.members.find((m) => m.id === id)
  const nameOf = (id: string) => (id === me?.id ? 'You' : (person(id)?.name ?? 'Someone'))
  const recent = [...state.expenses].sort((a, b) => b.at - a.at).slice(0, 30)

  return (
    <>
      <PaymentSummaryCard
        title="Your balance"
        amount={mine / 100}
        caption={mine > 0 ? 'The flat owes you this' : mine < 0 ? 'You owe this to the flat' : 'All square'}
        subCardTitle="Settle up"
        subCardSubtitle={plan.length ? `${plan.length} payment${plan.length > 1 ? 's' : ''} squares everyone` : 'Nobody owes anything'}
        avatars={state.members.slice(0, 4).map((m) => ({ src: m.avatarUrl, alt: m.name, color: m.color }))}
        moreCount={Math.max(0, state.members.length - 4)}
        onSubCardClick={() => setSettling(true)}
      />

      <Button size="lg" className="h-12 bg-[#ffc94d] text-[#1c1626] hover:bg-[#ffbe2e]" onClick={() => setAdding(true)}>
        <Plus className="mr-2 size-5" /> Add an expense
      </Button>

      <div className="rounded-[1.75rem] bg-white p-4 ring-1 ring-border dark:bg-card">
        <p className="px-1 pb-2 text-sm font-semibold">Recent</p>
        {recent.length === 0 && <p className="px-1 py-6 text-sm text-muted-foreground">Nothing yet. Add what you paid for the flat and Rota splits it evenly.</p>}
        <ul className="flex flex-col divide-y">
          {recent.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-1 py-3">
              <button
                type="button"
                disabled={e.kind === 'settle'}
                onClick={() => setOpen(e.id)}
                aria-label={e.kind === 'settle' ? undefined : `${e.title}: details and receipts`}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
              <MemberAvatar member={person(e.paidBy)} className="size-9 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-sm font-medium">
                  <span className="truncate">{e.kind === 'settle' ? `${nameOf(e.paidBy)} paid ${nameOf(e.split[0])} back` : e.title}</span>
                  {!!e.files?.length && (
                    <span className="flex shrink-0 items-center gap-0.5 text-xs font-normal text-muted-foreground" aria-label={`${e.files.length} receipt${e.files.length > 1 ? 's' : ''}`}>
                      <Paperclip className="size-3" />
                      {e.files.length > 1 && e.files.length}
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {e.kind === 'settle'
                    ? ago(e.at)
                    : `${nameOf(e.paidBy)} paid · split ${e.split.length === state.members.length ? 'with everyone' : `${e.split.length} ways`} · ${ago(e.at)}`}
                </p>
              </div>
              <span className="text-sm font-semibold tabular-nums">{euro(e.amount)}</span>
              </button>
              {(e.paidBy === me?.id || e.addedBy === me?.id || (e.kind === 'settle' && e.split[0] === me?.id)) && (
                <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" aria-label="Delete" onClick={() => void removeExpense(e)}>
                  <Trash2 className="size-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>

      <AddExpenseDrawer open={adding} onOpenChange={setAdding} onSave={addExpense} />
      <ExpenseDrawer expense={state.expenses.find((e) => e.id === open) ?? null} onClose={() => setOpen(null)} />

      <Drawer open={settling} onOpenChange={setSettling}>
        <DrawerContent>
          <div className="mx-auto w-full max-w-md">
            <DrawerHeader>
              <DrawerTitle>Settle up</DrawerTitle>
              <DrawerDescription>Pay each other however you like (cash, PayPal, bank), then tap Paid so Rota knows.</DrawerDescription>
            </DrawerHeader>
            <div className="flex flex-col gap-2 px-4">
              {plan.length === 0 && <p className="py-4 text-sm text-muted-foreground">Everyone is square. Nice.</p>}
              {plan.map((p) => (
                <div key={`${p.from}-${p.to}`} className="flex items-center gap-3 rounded-2xl border bg-background px-3 py-3">
                  <MemberAvatar member={person(p.from)} />
                  <p className="min-w-0 flex-1 text-sm">
                    <span className="font-semibold">{nameOf(p.from)}</span> {p.from === me?.id ? 'pay' : 'pays'} <span className="font-semibold">{nameOf(p.to)}</span>
                    <span className="block font-semibold tabular-nums">{euro(p.amount)}</span>
                  </p>
                  <Button size="sm" className="bg-[#1c1626] text-white dark:bg-[#c4b5fd] dark:text-[#150f1f]" onClick={() => void addExpense({ kind: 'settle', title: 'Settle up', amount: p.amount, paidBy: p.from, split: [p.to] })}>
                    Paid
                  </Button>
                </div>
              ))}
            </div>
            <DrawerFooter />
          </div>
        </DrawerContent>
      </Drawer>
    </>
  )
}

function AddExpenseDrawer({ open, onOpenChange, onSave }: { open: boolean; onOpenChange: (o: boolean) => void; onSave: (e: Omit<Expense, 'id' | 'at'>) => Promise<void> }) {
  const { state, me } = useFlat()
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [paidBy, setPaidBy] = useState(me?.id ?? '')
  const [split, setSplit] = useState<string[]>(() => state.members.map((m) => m.id))
  const [files, setFiles] = useState<ExpenseFile[]>([])
  const cents = parseCents(amount)
  const valid = title.trim() && cents > 0 && cents < 10_000_000 && split.length > 0 && paidBy

  const reset = () => {
    setTitle('')
    setAmount('')
    setPaidBy(me?.id ?? '')
    setSplit(state.members.map((m) => m.id))
    setFiles([])
  }
  const save = async () => {
    if (!valid) return
    await onSave({ kind: 'expense', title: title.trim().slice(0, 60), amount: cents, paidBy, split, ...(files.length ? { files } : {}) })
    setFiles([]) // saved with the expense, so closing mustn't delete them
    reset()
    onOpenChange(false)
  }
  /** What the phone read off a receipt fills the fields that are still empty */
  const fillFrom = (guess: ReceiptGuess) => {
    if (guess.title) setTitle((t) => t || guess.title!.slice(0, 60))
    if (guess.amount) setAmount((a) => a || (guess.amount! / 100).toFixed(2).replace('.', ','))
  }

  return (
    <Drawer
      open={open}
      onOpenChange={(o) => {
        if (o) reset()
        // Closed without saving: the receipts uploaded for it aren't needed
        else if (files.length) void deleteReceipts(files.map((f) => f.path))
        onOpenChange(o)
      }}
    >
      <DrawerContent>
        <div className="mx-auto w-full max-w-md">
          <DrawerHeader>
            <DrawerTitle>Add an expense</DrawerTitle>
            <DrawerDescription>Split evenly between the people you tick.</DrawerDescription>
          </DrawerHeader>
          <form
            className="flex max-h-[60svh] flex-col gap-4 overflow-y-auto px-4"
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
          >
            <ReceiptPicker value={files} onChange={setFiles} onRead={fillFrom} />
            <div className="grid grid-cols-[1fr_7rem] gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="exp-title">What for?</Label>
                <Input id="exp-title" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Groceries" className="h-12 text-base" />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="exp-amount">€</Label>
                <Input id="exp-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="0,00" className="h-12 text-base" />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label>Paid by</Label>
              <Select value={paidBy} onValueChange={setPaidBy}>
                <SelectTrigger className="h-12 text-base">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {state.members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.id === me?.id ? 'You' : m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label>Split between</Label>
              <div className="flex flex-col divide-y rounded-2xl border">
                {state.members.map((m) => (
                  <label key={m.id} className="flex items-center gap-3 px-3 py-2.5">
                    <MemberAvatar member={m} className="size-8" />
                    <span className="flex-1 text-sm font-medium">{m.id === me?.id ? 'You' : m.name}</span>
                    {split.includes(m.id) && cents > 0 && (
                      <span className="text-xs text-muted-foreground tabular-nums">{euro(Math.round(cents / split.length))}</span>
                    )}
                    <Checkbox checked={split.includes(m.id)} onCheckedChange={(c) => setSplit((s) => (c ? [...s, m.id] : s.filter((x) => x !== m.id)))} />
                  </label>
                ))}
              </div>
            </div>
            <button type="submit" hidden />
          </form>
          <DrawerFooter>
            <Button size="lg" onClick={() => void save()} disabled={!valid}>
              Add expense
            </Button>
          </DrawerFooter>
        </div>
      </DrawerContent>
    </Drawer>
  )
}

/** One expense: who paid, who shares it, and its receipts (anyone in the flat can add one) */
function ExpenseDrawer({ expense, onClose }: { expense: Expense | null; onClose: () => void }) {
  const { state, me, put } = useFlat()
  const nameOf = (id: string) => (id === me?.id ? 'You' : (state.members.find((m) => m.id === id)?.name ?? 'Someone'))
  return (
    <Drawer open={!!expense} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        {expense && (
          <div className="mx-auto w-full max-w-md">
            <DrawerHeader>
              <DrawerTitle>{expense.title}</DrawerTitle>
              <DrawerDescription>
                {euro(expense.amount)} · {nameOf(expense.paidBy)} paid {formatDistanceToNowStrict(expense.at, { addSuffix: true })}
              </DrawerDescription>
            </DrawerHeader>
            <div className="flex max-h-[60svh] flex-col gap-4 overflow-y-auto px-4">
              <div className="flex flex-col divide-y rounded-2xl border">
                {expense.split.map((id) => (
                  <div key={id} className="flex items-center gap-3 px-3 py-2.5">
                    <MemberAvatar member={state.members.find((m) => m.id === id)} className="size-8" />
                    <span className="flex-1 text-sm font-medium">{nameOf(id)}</span>
                    <span className="text-sm text-muted-foreground tabular-nums">{euro(Math.round(expense.amount / expense.split.length))}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-2">
                <Label>Receipts and bills</Label>
                <ReceiptPicker
                  value={expense.files ?? []}
                  onChange={(files) => void put('expenses', { ...expense, files })}
                  canRemove={(f) => f.addedBy === me?.id}
                />
              </div>
            </div>
            <DrawerFooter />
          </div>
        )}
      </DrawerContent>
    </Drawer>
  )
}

