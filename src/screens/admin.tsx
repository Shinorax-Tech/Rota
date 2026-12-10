import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { format, formatDistanceToNowStrict } from 'date-fns'
import { ArrowLeft, Bell, Bug, ChevronRight, Home, KeyRound, Lock, LogOut, MessageSquareHeart, RefreshCw, Search, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react'
import { Logo } from '@/components/app/brand'
import { MemberAvatar } from '@/components/app/member-avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { Input } from '@/components/ui/input'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '@/components/ui/item'
import { KpiStatCard } from '@/components/ui/kpi-stat-card'
import { Label } from '@/components/ui/label'
import { MessageLoading } from '@/components/ui/message-loading'
import { OtpInput } from '@/components/ui/otp-input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { errorToast, infoToast, RotaToaster } from '@/components/ui/toast1'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { adminActions, kpiMetrics, loadAdmin, type AdminData, type AdminFlat, type AdminUser, type LoadResult } from '@/lib/admin'
import { useFlat } from '@/lib/store'
import { ErrorGroups } from './admin-errors'
import { cn } from '@/lib/utils'

type Tab = 'people' | 'flats' | 'push' | 'errors' | 'activity' | 'feedback'

export const ago = (iso: string | null | undefined) => (iso ? `${formatDistanceToNowStrict(new Date(iso))} ago` : 'never')
const day = (iso: string) => format(new Date(iso), 'd MMM yyyy')
const isLocked = (u: AdminUser) => !!u.locked_until && new Date(u.locked_until) > new Date()
export const who = (u?: AdminUser) => (u ? { name: u.display_name, color: u.color, avatarUrl: u.avatar_url } : undefined)

const COL_LABEL: Record<string, string> = {
  chores: 'Chore',
  completions: 'Ticked chore',
  tasks: 'Task',
  swaps: 'Swap',
  reactions: 'Reaction',
  shopping: 'Shopping',
  expenses: 'Money',
  prefs: 'Notification settings',
}

/** The /admin page: everyone and every flat, with the fixes that used to need SQL */
export function AdminScreen() {
  const { user } = useFlat()
  const [result, setResult] = useState<LoadResult>()
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('people')
  const [userId, setUserId] = useState<string | null>(null)
  const [flatId, setFlatId] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setResult(await loadAdmin())
    setLoading(false)
  }, [])
  useEffect(() => {
    void reload()
  }, [reload])

  /** Runs a change, says how it went, then shows fresh data */
  const act = useCallback(
    async (done: string, change: () => Promise<string | null>) => {
      const err = await change()
      if (err) errorToast('That didn’t work', err)
      else infoToast(done)
      await reload()
      return err
    },
    [reload],
  )

  const data = result?.ok ? result.data : undefined
  const selectedUser = data?.users.find((u) => u.id === userId)
  const selectedFlat = data?.flats.find((f) => f.id === flatId)

  return (
    <div className="min-h-svh bg-muted/30">
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[calc(3rem+env(safe-area-inset-bottom))]">
        <header className="flex items-center gap-3">
          <Logo shape="round" className="size-10" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-xs text-muted-foreground">Signed in as @{user?.username}</p>
            <h1 className="text-xl font-semibold tracking-tight">Rota admin</h1>
          </div>
          <Button variant="outline" size="icon-sm" onClick={() => void reload()} disabled={loading} aria-label="Refresh">
            <RefreshCw className={cn('size-4', loading && 'animate-spin')} />
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href="/">
              <ArrowLeft className="mr-1 size-4" /> Rota
            </a>
          </Button>
        </header>

        {!result ? (
          <div className="grid min-h-[50svh] place-items-center" aria-label="Loading">
            <MessageLoading />
          </div>
        ) : !result.ok ? (
          <Blocked reason={result.reason} message={result.message} onRetry={() => void reload()} />
        ) : (
          <Portal
            data={result.data}
            tab={tab}
            setTab={setTab}
            openUser={setUserId}
            openFlat={setFlatId}
            act={act}
          />
        )}
      </main>

      {data && (
        <>
          <UserDrawer data={data} user={selectedUser} meId={user?.id} onClose={() => setUserId(null)} act={act} openFlat={(id) => { setUserId(null); setFlatId(id) }} />
          <FlatDrawer data={data} flat={selectedFlat} onClose={() => setFlatId(null)} act={act} openUser={(id) => { setFlatId(null); setUserId(id) }} onIdChanged={setFlatId} />
        </>
      )}
      <RotaToaster />
    </div>
  )
}

export type Act = (done: string, change: () => Promise<string | null>) => Promise<string | null>

function Blocked({ reason, message, onRetry }: { reason: 'forbidden' | 'not-installed' | 'error'; message: string; onRetry: () => void }) {
  return (
    <Card className="rounded-3xl">
      <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
        <Lock className="size-8 text-muted-foreground" />
        <h2 className="text-lg font-semibold">
          {reason === 'forbidden' ? 'This page is only for the Rota admin' : reason === 'not-installed' ? 'The admin portal isn’t set up yet' : 'The admin data didn’t load'}
        </h2>
        <p className="max-w-sm text-sm text-muted-foreground">
          {reason === 'forbidden'
            ? 'Log in with the admin account to use it.'
            : reason === 'not-installed'
              ? 'Run supabase/admin.sql once in the Supabase SQL Editor, then refresh.'
              : message}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <a href="/">Back to Rota</a>
          </Button>
          {reason !== 'forbidden' && <Button onClick={onRetry}>Try again</Button>}
        </div>
      </CardContent>
    </Card>
  )
}

function Portal({
  data,
  tab,
  setTab,
  openUser,
  openFlat,
  act,
}: {
  data: AdminData
  tab: Tab
  setTab: (t: Tab) => void
  openUser: (id: string) => void
  openFlat: (id: string) => void
  act: Act
}) {
  const metrics = useMemo(() => kpiMetrics(data.daily), [data.daily])
  const errors24h = data.errors.filter((e) => Date.now() - new Date(e.at).getTime() < 86400000).length
  const openErrors = data.errorGroups?.filter((g) => g.open).length
  const pushUsers = new Set(data.push.map((p) => p.user_id)).size
  const totals: Array<{ label: string; value: number; icon: ReactNode; go: Tab; warn?: boolean }> = [
    { label: 'People', value: data.users.length, icon: <Users className="size-4" />, go: 'people' },
    { label: 'Flats', value: data.flats.length, icon: <Home className="size-4" />, go: 'flats' },
    { label: 'With reminders', value: pushUsers, icon: <Bell className="size-4" />, go: 'push' },
    openErrors === undefined
      ? { label: 'Errors today', value: errors24h, icon: <Bug className="size-4" />, go: 'errors', warn: errors24h > 0 }
      : { label: 'Open errors', value: openErrors, icon: <Bug className="size-4" />, go: 'errors', warn: openErrors > 0 },
  ]

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {totals.map((t) => (
          <Card key={t.label} className="rounded-3xl">
            <button type="button" onClick={() => setTab(t.go)} className="flex w-full flex-col gap-1 p-4 text-left">
              <span className={cn('flex items-center gap-1.5 text-xs text-muted-foreground', t.warn && 'text-destructive')}>
                {t.icon} {t.label}
              </span>
              <span className={cn('text-2xl font-semibold tabular-nums', t.warn && 'text-destructive')}>{t.value}</span>
            </button>
          </Card>
        ))}
      </div>

      <KpiStatCard title="Growth" metrics={metrics} defaultPeriod="30D" />

      <SegmentedControl
        aria-label="Admin sections"
        stretch
        value={tab}
        onValueChange={setTab}
        className="overflow-x-auto"
        options={[
          { value: 'people', label: 'People' },
          { value: 'flats', label: 'Flats' },
          { value: 'push', label: 'Push' },
          { value: 'errors', label: 'Errors', badge: openErrors || undefined },
          { value: 'activity', label: 'Activity' },
          { value: 'feedback', label: 'Feedback' },
        ]}
      />

      {tab === 'people' && <PeopleList data={data} openUser={openUser} />}
      {tab === 'flats' && <FlatList data={data} openFlat={openFlat} />}
      {tab === 'push' && <PushList data={data} openUser={openUser} act={act} />}
      {tab === 'errors' &&
        (data.errorGroups ? (
          <ErrorGroups data={data} groups={data.errorGroups} act={act} />
        ) : (
          <>
            <Empty>Grouped errors, resolving and device details switch on once supabase/error-tracking.sql has been run in the SQL Editor.</Empty>
            <ErrorList data={data} act={act} />
          </>
        ))}
      {tab === 'activity' && <ActivityList data={data} openFlat={openFlat} />}
      {tab === 'feedback' && <FeedbackList data={data} />}
    </>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-3xl border border-dashed p-8 text-center text-sm text-muted-foreground">{children}</p>
}

function PeopleList({ data, openUser }: { data: AdminData; openUser: (id: string) => void }) {
  const [q, setQ] = useState('')
  const flatsOf = (id: string) => data.members.filter((m) => m.user_id === id).map((m) => data.flats.find((f) => f.id === m.apartment_id))
  const query = q.trim().toLowerCase()
  const people = data.users.filter((u) => !query || u.username.includes(query) || u.display_name.toLowerCase().includes(query))
  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or @username" className="h-11 rounded-full pl-10" />
      </div>
      <ItemGroup className="gap-2">
        {people.map((u) => {
          const flats = flatsOf(u.id)
          return (
            <Item key={u.id} variant="outline" asChild>
              <button type="button" onClick={() => openUser(u.id)}>
                <ItemMedia>
                  <MemberAvatar member={who(u)} />
                </ItemMedia>
                <ItemContent className="gap-0.5">
                  <ItemTitle>
                    {u.display_name}
                    {u.is_admin && <ShieldCheck className="size-3.5 text-violet-500" aria-label="Admin" />}
                  </ItemTitle>
                  <ItemDescription className="line-clamp-1 text-xs">
                    @{u.username} · {flats.length ? flats.map((f) => f?.name ?? '?').join(', ') : 'no flat'} · joined {ago(u.created_at)}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  {isLocked(u) ? (
                    <Badge variant="destructive">Locked</Badge>
                  ) : u.failed > 0 ? (
                    <Badge variant="outline">{u.failed} wrong PIN</Badge>
                  ) : null}
                  {!flats.length && <Badge variant="secondary">No flat</Badge>}
                  <ChevronRight className="size-4 text-muted-foreground" />
                </ItemActions>
              </button>
            </Item>
          )
        })}
        {!people.length && <Empty>No one matches “{q}”.</Empty>}
      </ItemGroup>
    </div>
  )
}

function FlatList({ data, openFlat }: { data: AdminData; openFlat: (id: string) => void }) {
  if (!data.flats.length) return <Empty>No flats yet.</Empty>
  return (
    <ItemGroup className="gap-2">
      {data.flats.map((f) => {
        const members = data.members.filter((m) => m.apartment_id === f.id)
        const pending = data.requests.filter((r) => r.apartment_id === f.id).length
        return (
          <Item key={f.id} variant="outline" asChild>
            <button type="button" onClick={() => openFlat(f.id)}>
              <ItemMedia>
                <div className="flex -space-x-2">
                  {members.slice(0, 3).map((m) => (
                    <MemberAvatar key={m.user_id} member={who(data.users.find((u) => u.id === m.user_id))} className="size-8 ring-2 ring-background" />
                  ))}
                  {!members.length && <div className="grid size-8 place-items-center rounded-full bg-muted text-xs">0</div>}
                </div>
              </ItemMedia>
              <ItemContent className="gap-0.5">
                <ItemTitle>{f.name}</ItemTitle>
                <ItemDescription className="line-clamp-1 text-xs">
                  <span className="font-mono">{f.id}</span> · {members.length} {members.length === 1 ? 'person' : 'people'} · {f.chores} chores · active {ago(f.last_activity)}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                {pending > 0 && <Badge>{pending} waiting</Badge>}
                <ChevronRight className="size-4 text-muted-foreground" />
              </ItemActions>
            </button>
          </Item>
        )
      })}
    </ItemGroup>
  )
}

function PushList({ data, openUser, act }: { data: AdminData; openUser: (id: string) => void; act: Act }) {
  const without = data.users.filter((u) => !data.push.some((p) => p.user_id === u.id))
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        One row per phone or browser that allowed notifications. Dead ones are removed automatically the next time a reminder bounces.
      </p>
      <ItemGroup className="gap-2">
        {data.push.map((p) => {
          const u = data.users.find((x) => x.id === p.user_id)
          const host = new URL(p.endpoint).host
          const kind = /apple/.test(host) ? 'iPhone / Safari' : /google|fcm/.test(host) ? 'Android / Chrome' : /mozilla/.test(host) ? 'Firefox' : /windows|wns/.test(host) ? 'Windows / Edge' : host
          return (
            <Item key={p.endpoint} variant="outline">
              <ItemMedia>
                <MemberAvatar member={who(u)} />
              </ItemMedia>
              <ItemContent className="gap-0.5">
                <ItemTitle>
                  <button type="button" className="hover:underline" onClick={() => u && openUser(u.id)}>
                    {u?.display_name ?? 'Unknown'}
                  </button>
                </ItemTitle>
                <ItemDescription className="line-clamp-1 text-xs">
                  {kind} · since {day(p.created_at)}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Confirm
                  title="Remove this subscription?"
                  description="This phone stops getting Rota notifications until the person turns reminders on again."
                  confirm="Remove"
                  onConfirm={() => act('Subscription removed', () => adminActions.deletePush(p.endpoint))}
                >
                  <Button variant="ghost" size="icon-sm" aria-label="Remove subscription">
                    <Trash2 className="size-4" />
                  </Button>
                </Confirm>
              </ItemActions>
            </Item>
          )
        })}
        {!data.push.length && <Empty>No one has turned on reminders yet.</Empty>}
      </ItemGroup>
      {without.length > 0 && (
        <p className="text-sm text-muted-foreground">
          No reminders: {without.map((u) => `@${u.username}`).join(', ')}
        </p>
      )}
    </div>
  )
}

function ErrorList({ data, act }: { data: AdminData; act: Act }) {
  const [open, setOpen] = useState<number | null>(null)
  if (!data.errors.length) return <Empty>No errors reported. The app sends one here whenever something crashes on someone’s phone.</Empty>
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <Confirm title="Clear all errors?" description="The list starts empty again." confirm="Clear" onConfirm={() => act('Errors cleared', adminActions.clearErrors)}>
          <Button variant="outline" size="sm">
            <Trash2 className="mr-1.5 size-4" /> Clear all
          </Button>
        </Confirm>
      </div>
      <ItemGroup className="gap-2">
        {data.errors.map((e) => {
          const u = data.users.find((x) => x.id === e.user_id)
          return (
            <Item key={e.id} variant="outline" asChild>
              <button type="button" onClick={() => setOpen(open === e.id ? null : e.id)}>
                <ItemContent className="gap-1">
                  <ItemTitle className="w-full break-all text-destructive">{e.message}</ItemTitle>
                  <ItemDescription className="text-xs">
                    {ago(e.at)} · {u ? `@${u.username}` : 'not logged in'} · {e.url ?? ''}
                  </ItemDescription>
                  {open === e.id && (
                    <pre className="mt-2 max-h-60 overflow-auto rounded-xl bg-muted p-3 text-[11px] whitespace-pre-wrap">
                      {e.source ?? 'No details'}
                      {'\n\n'}
                      {e.ua}
                    </pre>
                  )}
                </ItemContent>
              </button>
            </Item>
          )
        })}
      </ItemGroup>
    </div>
  )
}

function ActivityList({ data, openFlat }: { data: AdminData; openFlat: (id: string) => void }) {
  if (!data.activity.length) return <Empty>Nothing has happened yet.</Empty>
  return (
    <ItemGroup className="gap-2">
      {data.activity.map((a) => {
        const u = data.users.find((x) => x.id === a.by)
        const f = data.flats.find((x) => x.id === a.flat)
        return (
          <Item key={`${a.flat}-${a.col}-${a.id}`} variant="outline" size="sm" asChild>
            <button type="button" onClick={() => openFlat(a.flat)}>
              <ItemMedia>
                <MemberAvatar member={who(u)} className="size-8" />
              </ItemMedia>
              <ItemContent className="gap-0">
                <ItemTitle className="truncate">
                  {COL_LABEL[a.col] ?? a.col}
                  {a.title ? `: ${a.title}` : ''}
                </ItemTitle>
                <ItemDescription className="line-clamp-1 text-xs">
                  {u?.display_name ?? 'Someone'} · {f?.name ?? a.flat} · {ago(a.updated_at)}
                </ItemDescription>
              </ItemContent>
            </button>
          </Item>
        )
      })}
    </ItemGroup>
  )
}

/** Why people deleted their account (anonymous) */
function FeedbackList({ data }: { data: AdminData }) {
  if (!data.feedback) return <Empty>Feedback from deleted accounts shows here once supabase/membership.sql has been run in the SQL Editor.</Empty>
  if (!data.feedback.length) return <Empty>Nobody has deleted their account with feedback yet.</Empty>
  return (
    <ItemGroup className="gap-2">
      {data.feedback.map((f) => (
        <Item key={f.id} variant="outline" size="sm">
          <ItemMedia variant="icon">
            <MessageSquareHeart className="size-4" />
          </ItemMedia>
          <ItemContent className="gap-0.5">
            <ItemTitle>{f.reason ?? 'No reason picked'}</ItemTitle>
            {f.note && <p className="text-sm whitespace-pre-wrap text-foreground/80">{f.note}</p>}
            <ItemDescription className="text-xs">
              {ago(f.at)}
              {f.days != null ? ` · had an account for ${f.days} day${f.days === 1 ? '' : 's'}` : ''}
            </ItemDescription>
          </ItemContent>
        </Item>
      ))}
    </ItemGroup>
  )
}

/** Alert dialog around any button; optional "type X to confirm" */
export function Confirm({
  title,
  description,
  confirm,
  destructive,
  typeToConfirm,
  onConfirm,
  children,
}: {
  title: string
  description: ReactNode
  confirm: string
  destructive?: boolean
  typeToConfirm?: string
  onConfirm: () => Promise<unknown>
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const ready = !typeToConfirm || typed.trim().toUpperCase() === typeToConfirm.toUpperCase()
  return (
    <AlertDialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        setTyped('')
      }}
    >
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {typeToConfirm && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="confirm-text">
              Type <span className="font-mono font-semibold">{typeToConfirm}</span> to confirm
            </Label>
            <Input id="confirm-text" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className="font-mono" />
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            disabled={!ready || busy}
            onClick={async () => {
              setBusy(true)
              await onConfirm()
              setBusy(false)
              setOpen(false)
            }}
          >
            {busy ? <MessageLoading /> : confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  )
}

function UserDrawer({
  data,
  user,
  meId,
  onClose,
  act,
  openFlat,
}: {
  data: AdminData
  user?: AdminUser
  meId?: string
  onClose: () => void
  act: Act
  openFlat: (id: string) => void
}) {
  const [target, setTarget] = useState('')
  const [role, setRole] = useState<'member' | 'admin'>('member')
  const [leaveOthers, setLeaveOthers] = useState(true)
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    setTarget('')
    setRole('member')
    setLeaveOthers(true)
    setPin('')
  }, [user?.id])

  const memberships = user ? data.members.filter((m) => m.user_id === user.id) : []
  const request = user ? data.requests.find((r) => r.user_id === user.id) : undefined
  const isMe = user?.id === meId

  return (
    <Drawer open={!!user} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        {user && (
          <div className="mx-auto flex min-h-0 w-full max-w-lg flex-col gap-6 overflow-y-auto px-5 pb-8">
            <DrawerHeader className="flex items-center gap-3 px-0 text-left">
              <MemberAvatar member={who(user)} className="size-14" />
              <div className="min-w-0">
                <DrawerTitle className="flex items-center gap-2">
                  {user.display_name}
                  {user.is_admin && <Badge variant="secondary">Admin</Badge>}
                </DrawerTitle>
                <DrawerDescription>
                  @{user.username} · joined {day(user.created_at)}
                </DrawerDescription>
              </div>
            </DrawerHeader>

            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                ['Phones', user.sessions],
                ['Reminders', user.push],
                ['Last login', user.last_login ? formatDistanceToNowStrict(new Date(user.last_login)) : 'never'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl bg-muted/60 p-3">
                  <p className="text-[11px] text-muted-foreground">{label}</p>
                  <p className="truncate text-sm font-semibold">{value}</p>
                </div>
              ))}
            </div>

            <Section title="Flat">
              {memberships.map((m) => {
                const f = data.flats.find((x) => x.id === m.apartment_id)
                return (
                  <Item key={m.apartment_id} variant="outline" size="sm">
                    <ItemContent className="gap-0">
                      <ItemTitle>
                        <button type="button" className="hover:underline" onClick={() => openFlat(m.apartment_id)}>
                          {f?.name ?? m.apartment_id}
                        </button>
                      </ItemTitle>
                      <ItemDescription className="text-xs">
                        <span className="font-mono">{m.apartment_id}</span> · {m.role} · since {day(m.joined_at)}
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <Confirm
                        title={`Remove ${user.display_name} from ${f?.name ?? m.apartment_id}?`}
                        description="They lose access to this flat’s chores, calendar and money. Their account stays."
                        confirm="Remove"
                        destructive
                        onConfirm={() => act('Removed from the flat', () => adminActions.removeMember(user.id, m.apartment_id))}
                      >
                        <Button variant="ghost" size="sm">
                          Remove
                        </Button>
                      </Confirm>
                    </ItemActions>
                  </Item>
                )
              })}
              {!memberships.length && (
                <p className="text-sm text-muted-foreground">
                  Not in a flat{request ? `, waiting to join ${data.flats.find((f) => f.id === request.apartment_id)?.name ?? request.apartment_id}` : ''}.
                </p>
              )}

              <div className="flex flex-col gap-3 rounded-3xl border p-4">
                <Label>{memberships.length ? 'Move to another flat' : 'Put in a flat'}</Label>
                <Select value={target} onValueChange={setTarget}>
                  <SelectTrigger className="h-11 rounded-full">
                    <SelectValue placeholder="Choose a flat" />
                  </SelectTrigger>
                  <SelectContent>
                    {data.flats
                      .filter((f) => !memberships.some((m) => m.apartment_id === f.id))
                      .map((f) => (
                        <SelectItem key={f.id} value={f.id}>
                          {f.name} ({f.id})
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                <SegmentedControl
                  aria-label="Role in the flat"
                  stretch
                  value={role}
                  onValueChange={setRole}
                  options={[
                    { value: 'member', label: 'Member' },
                    { value: 'admin', label: 'Flat admin' },
                  ]}
                />
                {memberships.length > 0 && (
                  <label className="flex items-center justify-between gap-3 text-sm">
                    Leave their current flat
                    <Switch checked={leaveOthers} onCheckedChange={setLeaveOthers} />
                  </label>
                )}
                <Button
                  disabled={!target || busy}
                  onClick={async () => {
                    setBusy(true)
                    const name = data.flats.find((f) => f.id === target)?.name ?? target
                    const err = await act(`${user.display_name} is in ${name}`, () => adminActions.moveUser(user.id, target, role, leaveOthers))
                    if (!err) setTarget('')
                    setBusy(false)
                  }}
                >
                  <UserPlus className="mr-1.5 size-4" /> {memberships.length && leaveOthers ? 'Move' : 'Add'}
                </Button>
                <p className="text-xs text-muted-foreground">They’re added to every chore’s rotation, the same way an accepted join request does it.</p>
              </div>
            </Section>

            <Section title="PIN">
              {(isLocked(user) || user.failed > 0) && (
                <div className="flex items-center justify-between gap-3 rounded-3xl border p-4">
                  <p className="text-sm">
                    {isLocked(user) ? `Locked until ${format(new Date(user.locked_until!), 'HH:mm')}` : `${user.failed} wrong PIN ${user.failed === 1 ? 'try' : 'tries'}`}
                  </p>
                  <Button size="sm" variant="outline" onClick={() => void act('PIN unlocked', () => adminActions.unlock(user.id))}>
                    <KeyRound className="mr-1.5 size-4" /> Unlock
                  </Button>
                </div>
              )}
              <div className="flex flex-col items-center gap-3 rounded-3xl border p-4">
                <Label htmlFor="admin-new-pin">Set a new 4-digit PIN</Label>
                <OtpInput id="admin-new-pin" length={4} value={pin} onValueChange={setPin} />
                <Confirm
                  title={`Change ${user.display_name}’s PIN?`}
                  description={`Their new PIN will be ${pin}. Tell them in person; phones that are logged in stay logged in.`}
                  confirm="Change PIN"
                  onConfirm={async () => {
                    const err = await act('PIN changed', () => adminActions.setPin(user.id, pin))
                    if (!err) setPin('')
                  }}
                >
                  <Button className="w-full" disabled={pin.length !== 4}>
                    Save PIN
                  </Button>
                </Confirm>
              </div>
            </Section>

            <Section title="Account">
              <Confirm
                title={`Log ${user.display_name} out everywhere?`}
                description="Every phone they use asks for their PIN again."
                confirm="Log out"
                onConfirm={() => act('Logged out on every phone', () => adminActions.signOut(user.id))}
              >
                <Button variant="outline" disabled={isMe || !user.sessions}>
                  <LogOut className="mr-1.5 size-4" /> Log out on every phone
                </Button>
              </Confirm>
              <Confirm
                title={`Delete @${user.username}?`}
                description="Their account, PIN and reminders are deleted. A flat they created passes to a flatmate. This can’t be undone."
                confirm="Delete account"
                destructive
                typeToConfirm={user.username}
                onConfirm={async () => {
                  const err = await act('Account deleted', () => adminActions.deleteUser(user.id))
                  if (!err) onClose()
                }}
              >
                <Button variant="destructive" disabled={user.is_admin}>
                  <Trash2 className="mr-1.5 size-4" /> Delete account
                </Button>
              </Confirm>
            </Section>
          </div>
        )}
      </DrawerContent>
    </Drawer>
  )
}

function FlatDrawer({
  data,
  flat,
  onClose,
  act,
  openUser,
  onIdChanged,
}: {
  data: AdminData
  flat?: AdminFlat
  onClose: () => void
  act: Act
  openUser: (id: string) => void
  onIdChanged: (id: string) => void
}) {
  const [name, setName] = useState('')
  const [newId, setNewId] = useState('')
  const [addWho, setAddWho] = useState('')
  useEffect(() => {
    setName(flat?.name ?? '')
    setNewId('')
    setAddWho('')
  }, [flat?.id, flat?.name])

  const members = flat ? data.members.filter((m) => m.apartment_id === flat.id) : []
  const requests = flat ? data.requests.filter((r) => r.apartment_id === flat.id) : []
  const creator = data.users.find((u) => u.id === flat?.admin_id)
  const idOk = /^[A-Z0-9]{6}$/.test(newId) && newId !== flat?.id && !data.flats.some((f) => f.id === newId)

  return (
    <Drawer open={!!flat} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        {flat && (
          <div className="mx-auto flex min-h-0 w-full max-w-lg flex-col gap-6 overflow-y-auto px-5 pb-8">
            <DrawerHeader className="px-0 text-left">
              <DrawerTitle>{flat.name}</DrawerTitle>
              <DrawerDescription>
                <span className="font-mono">{flat.id}</span> · created {day(flat.created_at)} by {creator?.display_name ?? 'someone'} · {flat.items} saved items
              </DrawerDescription>
            </DrawerHeader>

            <Section title={`People (${members.length})`}>
              {members.map((m) => {
                const u = data.users.find((x) => x.id === m.user_id)
                return (
                  <Item key={m.user_id} variant="outline" size="sm">
                    <ItemMedia>
                      <MemberAvatar member={who(u)} className="size-8" />
                    </ItemMedia>
                    <ItemContent className="gap-0">
                      <ItemTitle>
                        <button type="button" className="hover:underline" onClick={() => openUser(m.user_id)}>
                          {u?.display_name ?? 'Unknown'}
                        </button>
                        {m.user_id === flat.admin_id && <Badge variant="outline">Creator</Badge>}
                      </ItemTitle>
                      <ItemDescription className="text-xs">
                        @{u?.username} · {m.role}
                        {m.away ? ' · away' : ''}
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() =>
                          void act(m.role === 'admin' ? 'Now a member' : 'Now a flat admin', () =>
                            adminActions.setRole(m.user_id, flat.id, m.role === 'admin' ? 'member' : 'admin'),
                          )
                        }
                      >
                        {m.role === 'admin' ? 'Make member' : 'Make admin'}
                      </Button>
                      <Confirm
                        title={`Remove ${u?.display_name ?? 'them'}?`}
                        description="They lose access to this flat. Their account stays."
                        confirm="Remove"
                        destructive
                        onConfirm={() => act('Removed from the flat', () => adminActions.removeMember(m.user_id, flat.id))}
                      >
                        <Button variant="ghost" size="icon-xs" aria-label="Remove">
                          <Trash2 className="size-3.5" />
                        </Button>
                      </Confirm>
                    </ItemActions>
                  </Item>
                )
              })}
              {requests.map((r) => {
                const u = data.users.find((x) => x.id === r.user_id)
                return (
                  <Item key={r.id} variant="muted" size="sm">
                    <ItemMedia>
                      <MemberAvatar member={who(u)} className="size-8" />
                    </ItemMedia>
                    <ItemContent className="gap-0">
                      <ItemTitle>{u?.display_name ?? 'Someone'} wants to join</ItemTitle>
                      <ItemDescription className="text-xs">asked {ago(r.created_at)}</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <Button size="xs" onClick={() => void act(`${u?.display_name ?? 'They'} joined`, () => adminActions.moveUser(r.user_id, flat.id, 'member', true))}>
                        Let in
                      </Button>
                    </ItemActions>
                  </Item>
                )
              })}
              <div className="flex gap-2">
                <Select value={addWho} onValueChange={setAddWho}>
                  <SelectTrigger className="h-10 flex-1 rounded-full">
                    <SelectValue placeholder="Add someone" />
                  </SelectTrigger>
                  <SelectContent>
                    {data.users
                      .filter((u) => !members.some((m) => m.user_id === u.id))
                      .map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.display_name} (@{u.username})
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                <Button disabled={!addWho} onClick={() => void act('Added to the flat', () => adminActions.moveUser(addWho, flat.id, 'member', true))}>
                  Add
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">Adding someone moves them out of any other flat.</p>
            </Section>

            <Section title="Name">
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  void act('Flat renamed', () => adminActions.renameFlat(flat.id, name))
                }}
              >
                <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="h-10 rounded-full" />
                <Button type="submit" disabled={!name.trim() || name.trim() === flat.name}>
                  Save
                </Button>
              </form>
            </Section>

            <Section title="Flat ID">
              <div className="flex gap-2">
                <Input
                  value={newId}
                  onChange={(e) => setNewId(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                  placeholder={flat.id}
                  className="h-10 rounded-full font-mono tracking-widest"
                />
                <Confirm
                  title={`Change ${flat.id} to ${newId}?`}
                  description="Everyone stays in the flat with all their chores, history and money. Old invite links and the old ID stop working."
                  confirm="Change ID"
                  onConfirm={async () => {
                    const err = await act(`The flat ID is now ${newId}`, () => adminActions.changeFlatId(flat.id, newId))
                    if (!err) onIdChanged(newId)
                  }}
                >
                  <Button disabled={!idOk}>Change</Button>
                </Confirm>
              </div>
              {newId.length === 6 && data.flats.some((f) => f.id === newId && f.id !== flat.id) && (
                <p className="text-xs text-destructive">{newId} is already taken.</p>
              )}
            </Section>

            <Section title="Danger zone">
              <Confirm
                title={`Delete ${flat.name}?`}
                description="The flat, its chores, history, shopping list and money are deleted. The people in it keep their accounts. This can’t be undone."
                confirm="Delete flat"
                destructive
                typeToConfirm={flat.id}
                onConfirm={async () => {
                  const err = await act('Flat deleted', () => adminActions.deleteFlat(flat.id))
                  if (!err) onClose()
                }}
              >
                <Button variant="destructive">
                  <Trash2 className="mr-1.5 size-4" /> Delete flat
                </Button>
              </Confirm>
            </Section>
          </div>
        )}
      </DrawerContent>
    </Drawer>
  )
}
