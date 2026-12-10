import { useState } from 'react'
import { formatDistanceToNowStrict } from 'date-fns'
import { Eye, EyeOff, Mail, NotebookText, Pencil, Phone, Plus, QrCode, Trash2, UserRound, Wifi } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CopyButton } from '@/components/ui/copy-button'
import { DestructiveButton } from '@/components/ui/destructive-button'
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { Input } from '@/components/ui/input'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemSeparator, ItemTitle } from '@/components/ui/item'
import { Label } from '@/components/ui/label'
import { QRCode } from '@/components/ui/qr-code'
import { PasswordInput } from '@/components/ui/password-input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Textarea } from '@/components/ui/textarea'
import { newId } from '@/lib/supabase'
import { useFlat } from '@/lib/store'
import type { InfoItem } from '@/lib/types'

type Kind = InfoItem['kind']
type Draft = Omit<InfoItem, 'updatedBy' | 'updatedAt'>

const blank = (kind: Kind, title = ''): Draft => ({ id: newId(), kind, title })

/** One-tap starters for the things every flat in Germany needs written down */
const STARTERS: Array<{ label: string; draft: () => Draft }> = [
  { label: 'Wi‑Fi', draft: () => blank('wifi') },
  { label: 'Landlord', draft: () => blank('contact', 'Landlord') },
  { label: 'Hausmeister', draft: () => blank('contact', 'Hausmeister') },
  { label: 'Quiet hours', draft: () => blank('note', 'Quiet hours') },
]

const KIND_ORDER: Kind[] = ['wifi', 'contact', 'note']
const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`

/** Flat menu → Flat info: Wi‑Fi, landlord and Hausmeister contacts, quiet hours and other notes. Everyone in the flat can edit. */
export function FlatInfoBoard() {
  const { state, me, put, remove } = useFlat()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [isNew, setIsNew] = useState(false)

  const items = [...state.info].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.title.localeCompare(b.title))
  const have = new Set(items.map((i) => (i.kind === 'wifi' ? 'wifi' : i.title.trim().toLowerCase())))
  const starters = STARTERS.filter((s) => {
    const d = s.draft()
    return !have.has(d.kind === 'wifi' ? 'wifi' : d.title.toLowerCase())
  })

  const open = (d: Draft, fresh: boolean) => {
    setDraft(d)
    setIsNew(fresh)
  }
  const editing = draft && state.info.find((i) => i.id === draft.id)
  const editedBy = editing && state.members.find((m) => m.id === editing.updatedBy)

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
        <div className="flex flex-col gap-1.5">
          <CardTitle className="text-base">Flat info</CardTitle>
          <CardDescription>Wi‑Fi, who to call and house rules. Only people in your flat can see this.</CardDescription>
        </div>
        <Button size="xs" variant="outline" onClick={() => open(blank('wifi'), true)} className="shrink-0">
          <Plus className="mr-1 size-3.5" /> Add
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 pt-0">
        {items.filter((i) => i.kind === 'wifi').map((i) => (
          <WifiTile key={i.id} item={i} onEdit={() => open(i, false)} />
        ))}

        {items.some((i) => i.kind !== 'wifi') && (
          <ItemGroup>
            {items
              .filter((i) => i.kind !== 'wifi')
              .map((i, n) => (
                <div key={i.id}>
                  {n > 0 && <ItemSeparator />}
                  {i.kind === 'contact' ? <ContactRow item={i} onEdit={() => open(i, false)} /> : <NoteRow item={i} onEdit={() => open(i, false)} />}
                </div>
              ))}
          </ItemGroup>
        )}

        {items.length === 0 && <p className="text-sm text-muted-foreground">Nothing here yet. Start with one of these:</p>}
        {starters.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {starters.map((s) => (
              <Button key={s.label} size="xs" variant="secondary" onClick={() => open(s.draft(), true)}>
                <Plus className="mr-1 size-3" /> {s.label}
              </Button>
            ))}
          </div>
        )}
      </CardContent>

      <Drawer open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DrawerContent>
          {draft && (
            <div className="mx-auto w-full max-w-md">
              <DrawerHeader>
                <DrawerTitle>{isNew ? 'Add to flat info' : `Edit ${draft.kind === 'wifi' ? 'Wi‑Fi' : draft.title || 'entry'}`}</DrawerTitle>
                <DrawerDescription>
                  {editing
                    ? `Last changed by ${editedBy?.name ?? 'a flatmate'}, ${formatDistanceToNowStrict(editing.updatedAt, { addSuffix: true })}.`
                    : 'Everyone in the flat can see and change this.'}
                </DrawerDescription>
              </DrawerHeader>
              <form
                id="info-form"
                className="flex flex-col gap-4 px-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!canSave(draft) || !me) return
                  void put('info', clean({ ...draft, updatedBy: me.id, updatedAt: Date.now() }))
                  setDraft(null)
                }}
              >
                {isNew && (
                  <SegmentedControl
                    aria-label="What kind of info"
                    stretch
                    value={draft.kind}
                    onValueChange={(kind) => setDraft({ ...draft, kind })}
                    options={[
                      { value: 'wifi', label: 'Wi‑Fi' },
                      { value: 'contact', label: 'Contact' },
                      { value: 'note', label: 'Note' },
                    ]}
                  />
                )}
                <InfoFields draft={draft} onChange={setDraft} />
                <button type="submit" hidden />
              </form>
              <DrawerFooter>
                <Button size="lg" type="submit" form="info-form" disabled={!canSave(draft)}>
                  {isNew ? 'Add' : 'Save'}
                </Button>
                {!isNew && (
                  <DestructiveButton
                    type="button"
                    onClick={() => {
                      void remove('info', draft.id)
                      setDraft(null)
                    }}
                  >
                    <Trash2 className="size-3.5" /> Delete
                  </DestructiveButton>
                )}
              </DrawerFooter>
            </div>
          )}
        </DrawerContent>
      </Drawer>
    </Card>
  )
}

const canSave = (d: Draft) =>
  d.kind === 'wifi' ? !!d.title.trim() : d.kind === 'contact' ? !!d.title.trim() && !!(d.name?.trim() || d.phone?.trim() || d.email?.trim()) : !!d.title.trim() && !!d.body?.trim()

/** Keep only the fields that belong to the kind, trimmed */
function clean(i: InfoItem): InfoItem {
  const t = (s?: string) => s?.trim() || undefined
  const base = { id: i.id, kind: i.kind, title: i.title.trim(), updatedBy: i.updatedBy, updatedAt: i.updatedAt }
  if (i.kind === 'wifi') return { ...base, secret: i.secret || undefined }
  if (i.kind === 'contact') return { ...base, name: t(i.name), phone: t(i.phone), email: t(i.email) }
  return { ...base, body: t(i.body) }
}

function InfoFields({ draft, onChange }: { draft: Draft; onChange: (d: Draft) => void }) {
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch })
  const field = 'h-12 text-base'
  if (draft.kind === 'wifi')
    return (
      <>
        <div className="flex flex-col gap-2">
          <Label htmlFor="info-ssid">Network name</Label>
          <Input id="info-ssid" maxLength={64} value={draft.title} onChange={(e) => set({ title: e.target.value })} placeholder="FRITZ!Box 7530 XY" autoComplete="off" className={field} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="info-pass">Password</Label>
          <PasswordInput id="info-pass" maxLength={128} value={draft.secret ?? ''} onChange={(e) => set({ secret: e.target.value })} autoComplete="off" spellCheck={false} className={field} />
        </div>
      </>
    )
  if (draft.kind === 'contact')
    return (
      <>
        <div className="flex flex-col gap-2">
          <Label htmlFor="info-role">Who are they?</Label>
          <Input id="info-role" maxLength={40} value={draft.title} onChange={(e) => set({ title: e.target.value })} placeholder="Landlord, Hausmeister, Stadtwerke…" className={field} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="info-name">Name</Label>
          <Input id="info-name" maxLength={60} value={draft.name ?? ''} onChange={(e) => set({ name: e.target.value })} placeholder="Frau Schmidt" className={field} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="info-phone">Phone</Label>
            <Input id="info-phone" type="tel" inputMode="tel" maxLength={30} value={draft.phone ?? ''} onChange={(e) => set({ phone: e.target.value })} placeholder="+49 4101 …" className={field} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="info-email">Email</Label>
            <Input id="info-email" type="email" maxLength={80} value={draft.email ?? ''} onChange={(e) => set({ email: e.target.value })} placeholder="name@mail.de" className={field} />
          </div>
        </div>
      </>
    )
  return (
    <>
      <div className="flex flex-col gap-2">
        <Label htmlFor="info-heading">Heading</Label>
        <Input id="info-heading" maxLength={40} value={draft.title} onChange={(e) => set({ title: e.target.value })} placeholder="Quiet hours" className={field} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="info-body">Note</Label>
        <Textarea
          id="info-body"
          maxLength={1000}
          rows={4}
          value={draft.body ?? ''}
          onChange={(e) => set({ body: e.target.value })}
          placeholder={draft.title.toLowerCase().includes('quiet') ? '22:00–6:00 every night, all day on Sundays and holidays.' : 'Anything the flat should know'}
          className="text-base"
        />
      </div>
    </>
  )
}

/** Escape \ ; , : " in a Wi‑Fi QR field, as phone cameras expect */
const qrEscape = (s: string) => s.replace(/([\\;,:"])/g, '\\$1')

/** The standard Wi‑Fi QR payload: iPhone and Android cameras offer to join the network */
const wifiQrValue = (ssid: string, password?: string) =>
  password ? `WIFI:T:WPA;S:${qrEscape(ssid)};P:${qrEscape(password)};;` : `WIFI:T:nopass;S:${qrEscape(ssid)};;`

function WifiTile({ item, onEdit }: { item: InfoItem; onEdit: () => void }) {
  const [shown, setShown] = useState(false)
  const [qr, setQr] = useState(false)
  return (
    <div className="blob blob-mint rounded-[1.5rem] p-4">
      <div className="flex items-center gap-2">
        <span className="grid size-9 place-items-center rounded-full bg-white/70">
          <Wifi className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs opacity-70">Wi‑Fi</p>
          <p className="truncate font-semibold">{item.title}</p>
        </div>
        <Button size="sm" variant="ghost" className="bg-white/60 hover:bg-white/80" onClick={() => setQr(true)} aria-label="Show Wi‑Fi QR code">
          <QrCode className="mr-1 size-4" /> QR
        </Button>
        <Button size="icon-sm" variant="ghost" className="hover:bg-white/50" onClick={onEdit} aria-label="Edit Wi‑Fi">
          <Pencil className="size-4" />
        </Button>
      </div>
      {item.secret ? (
        <div className="mt-3 flex items-center gap-2 rounded-2xl bg-white/60 py-1.5 pr-1.5 pl-3">
          <button
            type="button"
            onClick={() => setShown((s) => !s)}
            aria-pressed={shown}
            aria-label={shown ? 'Hide Wi‑Fi password' : 'Show Wi‑Fi password'}
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <span className={`min-w-0 flex-1 font-mono ${shown ? 'text-base break-all' : 'truncate text-lg tracking-widest'}`}>{shown ? item.secret : '••••••••••'}</span>
            {shown ? <EyeOff className="size-4 shrink-0 opacity-60" /> : <Eye className="size-4 shrink-0 opacity-60" />}
          </button>
          <CopyButton value={item.secret} ariaLabel="Copy Wi‑Fi password" className="border-transparent bg-white dark:bg-card" />
        </div>
      ) : (
        <p className="mt-3 text-sm opacity-70">No password saved. It may be an open network.</p>
      )}

      <Drawer open={qr} onOpenChange={setQr}>
        <DrawerContent>
          <div className="mx-auto w-full max-w-md">
            <DrawerHeader className="text-center">
              <DrawerTitle>Join {item.title}</DrawerTitle>
              <DrawerDescription>Guests point their phone camera at this code and tap to join. No typing the password.</DrawerDescription>
            </DrawerHeader>
            <div className="flex justify-center px-4 pb-2">
              <div className="rounded-[1.75rem] border bg-white p-4 shadow-sm dark:bg-card">
                <QRCode value={wifiQrValue(item.title, item.secret)} size={260} variant="rounded" margin={2} aria-label={`QR code to join the Wi‑Fi ${item.title}`} />
              </div>
            </div>
            <DrawerFooter>
              <Button size="lg" variant="outline" onClick={() => setQr(false)}>
                Done
              </Button>
            </DrawerFooter>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  )
}

function ContactRow({ item, onEdit }: { item: InfoItem; onEdit: () => void }) {
  const detail = [item.name, item.phone, item.email].filter(Boolean).join(' · ')
  return (
    <Item size="sm" className="px-0">
      <ItemMedia variant="icon" className="rounded-full">
        <UserRound />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{item.title}</ItemTitle>
        <ItemDescription className="break-words">{detail}</ItemDescription>
      </ItemContent>
      <ItemActions>
        {item.phone && (
          <Button size="icon-sm" variant="outline" asChild>
            <a href={telHref(item.phone)} aria-label={`Call ${item.title}`}>
              <Phone className="size-4" />
            </a>
          </Button>
        )}
        {item.email && (
          <Button size="icon-sm" variant="outline" asChild>
            <a href={`mailto:${item.email}`} aria-label={`Email ${item.title}`}>
              <Mail className="size-4" />
            </a>
          </Button>
        )}
        <Button size="icon-sm" variant="ghost" onClick={onEdit} aria-label={`Edit ${item.title}`}>
          <Pencil className="size-4" />
        </Button>
      </ItemActions>
    </Item>
  )
}

function NoteRow({ item, onEdit }: { item: InfoItem; onEdit: () => void }) {
  return (
    <Item size="sm" className="items-start px-0">
      <ItemMedia variant="icon" className="rounded-full">
        <NotebookText />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{item.title}</ItemTitle>
        <p className="text-sm whitespace-pre-line text-muted-foreground">{item.body}</p>
      </ItemContent>
      <ItemActions>
        <Button size="icon-sm" variant="ghost" onClick={onEdit} aria-label={`Edit ${item.title}`}>
          <Pencil className="size-4" />
        </Button>
      </ItemActions>
    </Item>
  )
}
