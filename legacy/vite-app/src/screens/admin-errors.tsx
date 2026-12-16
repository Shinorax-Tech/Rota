import { useMemo, useState, type ComponentType } from 'react'
import { format } from 'date-fns'
import { Bug, CheckCircle2, LayoutTemplate, RotateCcw, Trash2, Unplug, Zap } from 'lucide-react'
import { MemberAvatar } from '@/components/app/member-avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { adminActions, type AdminData, type ErrorGroup } from '@/lib/admin'
import { cn } from '@/lib/utils'
import { Confirm, Empty, Section, ago, who, type Act } from './admin'

/** Each kind of error gets its own icon tile and name */
const KIND: Record<ErrorGroup['kind'], { label: string; icon: ComponentType<{ className?: string }> }> = {
  crash: { label: 'Crash', icon: Bug },
  promise: { label: 'Failed action', icon: Zap },
  render: { label: 'Screen broke', icon: LayoutTemplate },
  network: { label: 'Database', icon: Unplug },
}

type Filter = 'open' | 'resolved' | 'all'

/**
 * The Errors tab: errors grouped by message, with how often and for whom, newest first.
 * Layout from 21st.dev "Audit Log With Icon Tiles" (olewandowski1/activity-3).
 */
export function ErrorGroups({ data, groups, act }: { data: AdminData; groups: ErrorGroup[]; act: Act }) {
  const [filter, setFilter] = useState<Filter>('open')
  const [openId, setOpenId] = useState<string | null>(null)
  const open = groups.filter((g) => g.open)
  const shown = filter === 'all' ? groups : filter === 'open' ? open : groups.filter((g) => !g.open)
  const selected = groups.find((g) => g.fingerprint === openId)
  const flatName = (id: string) => data.flats.find((f) => f.id === id)?.name ?? id

  if (!groups.length)
    return <Empty>No errors reported. When something breaks on someone’s phone, it shows up here with who, where and on which device.</Empty>

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <SegmentedControl
          aria-label="Which errors"
          className="flex-1"
          stretch
          value={filter}
          onValueChange={setFilter}
          options={[
            { value: 'open', label: 'Open', badge: open.length || undefined },
            { value: 'resolved', label: 'Resolved' },
            { value: 'all', label: 'All' },
          ]}
        />
        <Confirm title="Clear all errors?" description="Every error and its resolved mark is deleted. The list starts empty again." confirm="Clear" destructive onConfirm={() => act('Errors cleared', adminActions.clearErrors)}>
          <Button variant="outline" size="icon-sm" aria-label="Clear all errors">
            <Trash2 className="size-4" />
          </Button>
        </Confirm>
      </div>

      {!shown.length ? (
        <Empty>{filter === 'open' ? 'Nothing open. Everything reported so far is resolved. 🎉' : 'Nothing here yet.'}</Empty>
      ) : (
        <div className="w-full overflow-hidden rounded-3xl border border-border bg-background">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h2 className="text-sm font-semibold">{filter === 'open' ? 'Open errors' : filter === 'resolved' ? 'Resolved errors' : 'All errors'}</h2>
            <Badge variant="secondary">Last 90 days</Badge>
          </div>
          <ul className="flex flex-col divide-y divide-border">
            {shown.map((g) => {
              const Icon = KIND[g.kind]?.icon ?? Bug
              return (
                <li key={g.fingerprint}>
                  <button type="button" onClick={() => setOpenId(g.fingerprint)} className="flex w-full items-start gap-3 px-5 py-4 text-left transition-colors hover:bg-muted/40">
                    <span
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/40 text-muted-foreground',
                        g.open && 'border-destructive/30 bg-destructive/10 text-destructive',
                      )}
                    >
                      <Icon className="size-4.5" aria-hidden="true" />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <h3 className="line-clamp-2 text-sm font-semibold break-words">{g.message}</h3>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline">{KIND[g.kind]?.label ?? g.kind}</Badge>
                        {g.came_back && <Badge variant="destructive">Came back</Badge>}
                        {!g.open && <Badge variant="secondary">Resolved</Badge>}
                      </div>
                      <p className="text-xs/relaxed text-muted-foreground">
                        {g.count}× · {g.users === 0 ? 'not logged in' : g.users === 1 ? '1 person' : `${g.users} people`}
                        {g.flats.length > 0 && ` · ${g.flats.map(flatName).join(', ')}`}
                        {g.count_24h > 0 && ` · ${g.count_24h} today`}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{ago(g.last_seen)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <ErrorDrawer data={data} group={selected} onClose={() => setOpenId(null)} act={act} flatName={flatName} />
    </div>
  )
}

function ErrorDrawer({
  data,
  group: g,
  onClose,
  act,
  flatName,
}: {
  data: AdminData
  group?: ErrorGroup
  onClose: () => void
  act: Act
  flatName: (id: string) => string
}) {
  const [busy, setBusy] = useState(false)
  const devices = useMemo(() => count(g?.events.map((e) => e.device ?? 'Unknown device') ?? []), [g])
  const pages = useMemo(() => count(g?.events.map((e) => e.page ?? 'Unknown page') ?? []), [g])
  const releases = useMemo(() => count(g?.events.map((e) => e.release ?? '?') ?? []), [g])
  const latest = g?.events[0]
  const resolver = data.users.find((u) => u.id === g?.resolved_by)

  return (
    <Drawer open={!!g} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        {g && (
          <div className="mx-auto flex min-h-0 w-full max-w-lg flex-col gap-6 overflow-y-auto px-5 pb-8">
            <DrawerHeader className="px-0 text-left">
              <DrawerTitle className="break-words">{g.message}</DrawerTitle>
              <DrawerDescription>
                {KIND[g.kind]?.label ?? g.kind} · {g.count}× since {format(new Date(g.first_seen), 'd MMM')} · last {ago(g.last_seen)}
              </DrawerDescription>
            </DrawerHeader>

            <div className="flex flex-col gap-2">
              {g.came_back && (
                <p className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
                  Marked resolved {ago(g.resolved_at)}, but it happened again since.
                </p>
              )}
              {!g.open && (
                <p className="rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground">
                  Resolved {ago(g.resolved_at)}
                  {resolver ? ` by @${resolver.username}` : ''}. If it happens again it moves back to Open.
                </p>
              )}
              <div className="flex gap-2">
                <Button
                  className="flex-1"
                  variant={g.open ? 'default' : 'outline'}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true)
                    const err = await act(g.open ? 'Marked resolved' : 'Reopened', () => adminActions.resolveError(g.fingerprint, g.open))
                    setBusy(false)
                    if (!err && g.open) onClose()
                  }}
                >
                  {g.open ? <CheckCircle2 className="mr-1.5 size-4" /> : <RotateCcw className="mr-1.5 size-4" />}
                  {g.open ? 'Mark resolved' : 'Reopen'}
                </Button>
                <Confirm
                  title="Delete this error?"
                  description={`All ${g.count} reports of it are deleted.`}
                  confirm="Delete"
                  destructive
                  onConfirm={async () => {
                    const err = await act('Error deleted', () => adminActions.deleteError(g.fingerprint))
                    if (!err) onClose()
                  }}
                >
                  <Button variant="outline" size="icon" aria-label="Delete this error">
                    <Trash2 className="size-4" />
                  </Button>
                </Confirm>
              </div>
            </div>

            <Section title={`Who (${g.users})`}>
              {g.user_ids.length === 0 ? (
                <p className="text-sm text-muted-foreground">Only people who weren’t logged in.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {g.user_ids.map((id) => {
                    const u = data.users.find((x) => x.id === id)
                    return (
                      <span key={id} className="flex items-center gap-1.5 rounded-full border py-1 pr-3 pl-1 text-sm">
                        <MemberAvatar member={who(u)} className="size-6" />@{u?.username ?? 'deleted'}
                      </span>
                    )
                  })}
                </div>
              )}
              {g.flats.length > 0 && <p className="text-sm text-muted-foreground">Flats: {g.flats.map(flatName).join(', ')}</p>}
            </Section>

            <Section title="Where">
              <Facts rows={[['Devices', devices], ['Pages', pages], ['App version', releases]]} />
            </Section>

            {latest?.source && (
              <Section title="Details (latest)">
                <pre className="max-h-64 overflow-auto rounded-2xl bg-muted p-3 text-[11px] whitespace-pre-wrap">{latest.source}</pre>
              </Section>
            )}

            <Section title={`Recent (${g.events.length}${g.count > g.events.length ? ` of ${g.count}` : ''})`}>
              <ul className="flex flex-col divide-y divide-border rounded-2xl border">
                {g.events.map((e) => {
                  const u = data.users.find((x) => x.id === e.user_id)
                  return (
                    <li key={e.id} className="flex flex-col gap-0.5 px-4 py-2.5 text-sm">
                      <span className="flex justify-between gap-2">
                        <span className="truncate font-medium">{u ? `@${u.username}` : 'Not logged in'}</span>
                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{format(new Date(e.at), 'd MMM, HH:mm')}</span>
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {[e.device, e.page, e.flat && flatName(e.flat)].filter(Boolean).join(' · ')}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </Section>
          </div>
        )}
      </DrawerContent>
    </Drawer>
  )
}

/** "iPhone · Safari (3), Android 14 · Chrome (1)" */
function count(values: string[]) {
  const m = new Map<string, number>()
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1])
}

function Facts({ rows }: { rows: Array<[string, Array<[string, number]>]> }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
      {rows.map(([label, values]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="flex flex-col">
            {values.map(([v, n]) => (
              <span key={v} className="break-words">
                {v}
                {values.length > 1 && <span className="text-muted-foreground"> ({n})</span>}
              </span>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  )
}
