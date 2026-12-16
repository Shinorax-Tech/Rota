// The panels of the flat menu (what used to be the House tab), one component per row
import { useMemo, useState } from 'react'
import type { UploadAdapter } from '@uploadcn/core'
import {
  Check,
  Copy,
  DoorOpen,
  EllipsisVertical,
  House,
  KeyRound,
  MapPin,
  Moon,
  Share2,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Sun,
  Trash2,
  UserMinus,
  UserX,
  Vibrate,
  Volume2,
  X,
} from 'lucide-react'
import { AvatarUpload } from '@/components/avatar-upload'
import { MemberAvatar } from '@/components/app/member-avatar'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { FeedbackForm } from '@/components/ui/feedback-form'
import { Label } from '@/components/ui/label'
import { MessageLoading } from '@/components/ui/message-loading'
import { OtpInput } from '@/components/ui/otp-input'
import { PinConfirm } from '@/components/ui/pin-confirm'
import { RadioCards } from '@/components/ui/radio-cards'
import { Switch } from '@/components/ui/switch'
import { infoToast } from '@/components/ui/toast1'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useTheme } from '@/lib/theme'
import { useFlat } from '@/lib/store'
import { useFlatPhoto } from '@/lib/photo'
import { previewFeedback, setFeedbackPrefs, useFeedbackPrefs } from '@/lib/feedback'
import { avatarAdapter } from '@/lib/supabase'
import { forgetHomeSpot, locationSupported, presenceText, saveHomeSpot, setLocationOn, useLocationPrefs } from '@/lib/presence'
import type { Member, Presence } from '@/lib/types'

export const inviteLink = (id: string) => `${location.origin}${location.pathname}?join=${id}`

/** A line of grey help text at the top of a panel */
const Lead = ({ children }: { children: React.ReactNode }) => <p className="mb-4 text-sm text-muted-foreground">{children}</p>

export function JoinRequests() {
  const { requests, answerRequest } = useFlat()
  const [answering, setAnswering] = useState<string | null>(null)
  return (
    <>
      <Lead>These people asked to join using the apartment ID or an invite link.</Lead>
      {requests.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No one is waiting right now.</p>
      ) : (
        <Card>
          <CardContent className="flex flex-col divide-y py-1">
            {requests.map((r) => (
              <div key={r.id} className="flex items-center gap-3 py-3">
                <MemberAvatar member={r.user && { name: r.user.display_name, color: r.user.color, avatarUrl: r.user.avatar_url }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.user?.display_name}</p>
                  <p className="truncate text-sm text-muted-foreground">@{r.user?.username}</p>
                </div>
                {answering === r.id ? (
                  <MessageLoading />
                ) : (
                  <>
                    <Button
                      size="icon"
                      variant="outline"
                      aria-label={`Decline ${r.user?.display_name}`}
                      onClick={async () => {
                        setAnswering(r.id)
                        await answerRequest(r, false)
                        setAnswering(null)
                      }}
                    >
                      <X className="size-4" />
                    </Button>
                    <Button
                      size="icon"
                      aria-label={`Accept ${r.user?.display_name}`}
                      onClick={async () => {
                        setAnswering(r.id)
                        await answerRequest(r, true)
                        setAnswering(null)
                      }}
                    >
                      <Check className="size-4" />
                    </Button>
                  </>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </>
  )
}

export function InviteFlatmates() {
  const { apartment, isAdmin } = useFlat()
  const [copied, setCopied] = useState<'id' | 'link' | null>(null)
  if (!apartment) return null
  const copy = async (what: 'id' | 'link') => {
    await navigator.clipboard.writeText(what === 'id' ? apartment.id : inviteLink(apartment.id))
    setCopied(what)
    setTimeout(() => setCopied(null), 1500)
  }
  const share = async () => {
    const data = { title: apartment.name, text: `Join ${apartment.name} on Rota`, url: inviteLink(apartment.id) }
    if (navigator.share) await navigator.share(data).catch(() => {})
    else await copy('link')
  }
  return (
    <div className="blob blob-lavender rounded-[1.75rem] p-5">
      <button onClick={() => void copy('id')} className="flex w-full items-center justify-between text-left">
        <span>
          <span className="block text-xs opacity-70">Apartment ID</span>
          <span className="font-mono text-3xl font-semibold tracking-[0.2em]">{apartment.id}</span>
        </span>
        <span className="grid size-11 place-items-center rounded-full bg-white/70">
          {copied === 'id' ? <Check className="size-5" /> : <Copy className="size-5" />}
        </span>
      </button>
      <p className="mt-3 text-sm opacity-70">
        Send the link or the ID. Either way they send a join request that {isAdmin ? 'you or another admin' : 'an admin'} accepts.
      </p>
      <Button size="lg" className="mt-4 h-12 w-full bg-[#17111f] text-white hover:bg-[#17111f]/90" onClick={() => void share()}>
        <Share2 className="mr-2 size-4" /> {copied === 'link' ? 'Link copied' : 'Share invite link'}
      </Button>
    </div>
  )
}

type FlatmateAction = 'make-admin' | 'remove-admin' | 'remove' | 'everyone-admin'

/** Admin actions on one flatmate: pick what to do, then confirm with your own PIN */
function FlatmateDialog({ member, onClose }: { member: Member | 'everyone' | null; onClose: () => void }) {
  const { state, apartment, setRole, removeFlatmate } = useFlat()
  const [action, setAction] = useState<FlatmateAction | null>(null)
  const open = member !== null
  const close = () => {
    onClose()
    setTimeout(() => setAction(null), 200)
  }
  if (!apartment) return null
  const everyone = member === 'everyone'
  const m = everyone ? null : member
  const step: FlatmateAction | null = everyone ? 'everyone-admin' : action
  const isAdmin = !!m && m.role === 'admin'

  const confirm = {
    'make-admin': { icon: ShieldCheck, title: `Make ${m?.name} an admin?`, text: 'Admins can accept join requests, change chores for everyone and manage flatmates.', label: 'Make admin', danger: false },
    'remove-admin': { icon: ShieldOff, title: `Take admin away from ${m?.name}?`, text: 'They stay in the flat and keep their chores.', label: 'Take admin away', danger: true },
    remove: {
      icon: UserMinus,
      title: `Remove ${m?.name} from ${apartment.name}?`,
      text: 'They leave the flat and every chore rotation, and their open one-off tasks are shared out between the rest of you. Everyone else keeps their turns. They can ask to join again.',
      label: 'Remove from flat',
      danger: true,
    },
    'everyone-admin': { icon: ShieldCheck, title: 'Make everyone admin?', text: 'Every flatmate can then accept join requests and manage flatmates.', label: 'Make everyone admin', danger: false },
  } as const

  const run = async (pin: string) => {
    if (!step) return null
    const err =
      step === 'remove'
        ? await removeFlatmate(m!.id, pin)
        : step === 'everyone-admin'
          ? await setRole(state.members.map((x) => x.id), 'admin', pin)
          : await setRole([m!.id], step === 'make-admin' ? 'admin' : 'member', pin)
    if (!err) {
      infoToast(step === 'remove' ? `${m?.name} left the flat` : 'Admins updated')
      close()
    }
    return err
  }

  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && close()}>
      <AlertDialogContent className="max-h-[90svh] overflow-y-auto">
        {step ? (
          <>
            <AlertDialogTitle className="sr-only">{confirm[step].title}</AlertDialogTitle>
            <AlertDialogDescription className="sr-only">Confirm with your PIN</AlertDialogDescription>
            <PinConfirm
              key={step}
              autoFocus
              icon={confirm[step].icon}
              title={confirm[step].title}
              text={confirm[step].text}
              confirmLabel={confirm[step].label}
              tone={confirm[step].danger ? 'danger' : 'default'}
              onConfirm={run}
              onCancel={everyone ? close : () => setAction(null)}
              cancelLabel={everyone ? 'Cancel' : 'Back'}
            />
          </>
        ) : (
          m && (
            <>
              <div className="flex items-center gap-3">
                <MemberAvatar member={m} className="size-12" />
                <div className="min-w-0">
                  <AlertDialogTitle className="truncate">{m.name}</AlertDialogTitle>
                  <AlertDialogDescription>
                    @{m.username} · {isAdmin ? 'Admin' : 'Flatmate'}
                  </AlertDialogDescription>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Button variant="outline" size="lg" className="h-12 justify-start gap-3" onClick={() => setAction(isAdmin ? 'remove-admin' : 'make-admin')}>
                  {isAdmin ? <ShieldOff className="size-4" /> : <ShieldCheck className="size-4" />}
                  {isAdmin ? 'Take admin away' : 'Make admin'}
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="h-12 justify-start gap-3 text-destructive hover:text-destructive"
                  onClick={() => setAction('remove')}
                >
                  <UserMinus className="size-4" /> Remove from flat
                </Button>
              </div>
              <p className="text-center text-xs text-muted-foreground">You’ll confirm with your own PIN.</p>
              <AlertDialogCancel className="h-11 rounded-full">Close</AlertDialogCancel>
            </>
          )
        )}
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function WhosHome() {
  const { state, me, apartment, isAdmin, setAway } = useFlat()
  const [managing, setManaging] = useState<Member | 'everyone' | null>(null)
  if (!apartment) return null
  return (
    <>
      <YourStatus />
      <Lead>
        The dot shows who’s home right now. It’s just so you know and never changes the chores. Going away for a while? Switch someone off and the chores rotate between the rest until they’re back.
        {isAdmin ? ' Tap the dots next to someone to change admins or remove them. You’ll need your PIN.' : ''}
      </Lead>
      <Card>
        <CardContent className="flex flex-col divide-y py-1">
          {state.members.map((m) => {
            const creator = m.id === apartment.admin_id
            const admin = creator || m.role === 'admin'
            return (
              <div key={m.id} className="flex items-center gap-3 py-3">
                <MemberAvatar member={m} showPresence />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {m.name} {m.id === me?.id && <span className="text-sm font-normal text-muted-foreground">(you)</span>}
                  </p>
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <span className="truncate">{m.away ? 'On a break from chores' : presenceText(m)}</span>
                    {admin && (
                      <Badge variant="secondary" className="px-1.5 py-0 text-[11px]">
                        {creator ? 'Owner' : 'Admin'}
                      </Badge>
                    )}
                  </p>
                </div>
                <Switch checked={!m.away} aria-label={`${m.name} does chores (off means on a break)`} onCheckedChange={(on) => void setAway(m.id, !on)} />
                {isAdmin &&
                  (m.id !== me?.id && !creator ? (
                    <Button variant="ghost" size="icon-sm" className="-mr-2" aria-label={`Manage ${m.name}`} onClick={() => setManaging(m)}>
                      <EllipsisVertical className="size-4" />
                    </Button>
                  ) : (
                    <span className="-mr-2 size-9 shrink-0" aria-hidden />
                  ))}
              </div>
            )
          })}
          {isAdmin && state.members.some((m) => m.role !== 'admin' && m.id !== apartment.admin_id) && (
            <div className="py-3">
              <Button variant="outline" className="w-full" onClick={() => setManaging('everyone')}>
                <ShieldCheck className="mr-2 size-4" /> Make everyone admin
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
      <FlatmateDialog member={managing} onClose={() => setManaging(null)} />
    </>
  )
}

/** My own Home / Out, and the optional location check that sets it when Rota opens */
function YourStatus() {
  const { me, setPresence } = useFlat()
  const location = useLocationPrefs()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!me) return null
  const set = async (s: Presence) => {
    setError(await setPresence(s))
  }
  const saveSpot = async () => {
    setBusy(true)
    setError(null)
    const err = await saveHomeSpot()
    setBusy(false)
    if (err) return setError(err)
    // Saved while at home, so I'm home now
    setError(await setPresence('home'))
    infoToast('Home spot saved', 'Rota now checks it each time you open the app.')
  }
  return (
    <Card className="mb-5">
      <CardContent className="flex flex-col gap-4 py-4">
        <div className="flex items-center gap-3">
          <MemberAvatar member={me} showPresence className="size-11" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">Your status</p>
            <p className="text-sm text-muted-foreground">{presenceText(me)}</p>
          </div>
        </div>
        <SegmentedControl<Presence | ''>
          aria-label="Your status"
          stretch
          options={[
            { value: 'home', label: 'Home' },
            { value: 'out', label: 'Out' },
          ]}
          value={me.presence === 'home' || me.presence === 'out' ? me.presence : ''}
          onValueChange={(v) => v && void set(v)}
        />
        <div className="flex items-start gap-3 border-t pt-4">
          <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <Label htmlFor="presence-location" className="font-medium">
              Use my location
            </Label>
            <p className="text-xs text-muted-foreground">
              {location.home
                ? 'When you open Rota, your phone checks if you’re near home and sets Home or Out. Your location stays on this phone; the others only see Home or Out.'
                : 'Save your home spot once while you’re in the flat. Then each time you open Rota it sets Home or Out for you. Your location stays on this phone.'}
            </p>
          </div>
          {location.home && <Switch id="presence-location" checked={location.on} onCheckedChange={setLocationOn} />}
        </div>
        {!location.home ? (
          <Button variant="outline" className="h-11" disabled={busy || !locationSupported()} onClick={() => void saveSpot()}>
            <House className="mr-2 size-4" /> {busy ? 'Finding you…' : 'I’m home: save this spot'}
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button variant="outline" className="h-10 flex-1" disabled={busy} onClick={() => void saveSpot()}>
              {busy ? 'Finding you…' : 'Save this spot again'}
            </Button>
            <Button variant="ghost" className="h-10 text-muted-foreground" onClick={forgetHomeSpot}>
              Forget it
            </Button>
          </div>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  )
}

/** Leave the flat. The creator hands it over first (or deletes it when they live alone). */
export function LeaveFlat({ onDone, goTo }: { onDone: () => void; goTo: (panel: string) => void }) {
  const { apartment, user, state, leaveApartment } = useFlat()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!apartment || !user) return null
  const isCreator = apartment.admin_id === user.id
  const alone = state.members.length <= 1

  if (isCreator)
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="grid size-14 place-items-center rounded-2xl bg-[#ede7f8] text-[#4c2fd1] dark:bg-white/10 dark:text-[#c4b5fd]" aria-hidden>
          <KeyRound className="size-6" />
        </span>
        <h3 className="text-xl font-semibold tracking-tight">{alone ? 'You’re the only one here' : 'Hand the flat over first'}</h3>
        <p className="text-sm text-muted-foreground">
          {alone
            ? `If nobody else is moving in, delete ${apartment.name} instead. Or invite a flatmate and hand it to them.`
            : `You made ${apartment.name}, so someone else needs to look after it before you go. After that you can leave like anyone else.`}
        </p>
        <Button size="lg" className="h-12 w-full" onClick={() => goTo(alone ? 'invite' : 'handover')}>
          {alone ? 'Invite flatmates' : 'Hand the flat over'}
        </Button>
        {alone && (
          <Button variant="ghost" className="w-full text-destructive hover:text-destructive" onClick={() => goTo('delete-apartment')}>
            Delete apartment
          </Button>
        )}
      </div>
    )

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-destructive/10 text-destructive" aria-hidden>
        <DoorOpen className="size-6" />
      </span>
      <h3 className="text-xl font-semibold tracking-tight">Leave {apartment.name}?</h3>
      <p className="text-sm text-muted-foreground">
        You come off every chore rotation, your open one-off tasks are shared out between your flatmates and your swap requests are cancelled. Your flatmates keep their turns. Your account stays, and you can join this flat or
        another one later.
      </p>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button
        size="lg"
        variant="destructive"
        className="h-12 w-full"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          const err = await leaveApartment()
          setBusy(false)
          if (err) setError(err)
          else onDone()
        }}
      >
        {busy ? <MessageLoading /> : 'Leave flat'}
      </Button>
      <Button variant="ghost" className="w-full" disabled={busy} onClick={() => goTo('')}>
        Stay
      </Button>
    </div>
  )
}

/** The creator hands the flat to a flatmate: pick who, then confirm with the PIN */
export function HandOverFlat({ onDone }: { onDone: () => void }) {
  const { apartment, user, state, transferOwnership } = useFlat()
  const others = state.members.filter((m) => m.id !== user?.id)
  const [to, setTo] = useState(others.length === 1 ? others[0].id : '')
  if (!apartment || !user) return null
  if (!others.length)
    return <p className="py-6 text-center text-sm text-muted-foreground">There’s nobody to hand {apartment.name} to yet. Invite a flatmate first.</p>
  const who = others.find((m) => m.id === to)
  return (
    <div className="flex flex-col gap-6">
      <Lead>The new owner can delete the flat and hand it on again. You stay an admin and can leave afterwards.</Lead>
      <RadioCards
        label="Who should look after the flat?"
        value={to}
        onChange={setTo}
        options={others.map((m) => ({
          value: m.id,
          title: m.name,
          description: `@${m.username}`,
          badge: m.role === 'admin' ? 'Admin' : undefined,
          trailing: <MemberAvatar member={m} />,
        }))}
      />
      <Card>
        <CardContent className="py-6">
          <PinConfirm
            icon={KeyRound}
            title={who ? `Hand ${apartment.name} to ${who.name}?` : 'Pick a flatmate'}
            text={who ? 'They become the owner straight away.' : 'Choose who gets the flat, then type your PIN.'}
            confirmLabel="Hand it over"
            disabled={!who}
            onConfirm={async (pin) => {
              const err = await transferOwnership(to, pin)
              if (!err) {
                infoToast(`${who?.name} now owns ${apartment.name}`)
                onDone()
              }
              return err
            }}
          />
        </CardContent>
      </Card>
    </div>
  )
}

/** Admins pick the flat's photo; everyone sees it on the flat name */
export function FlatPhotoSettings() {
  const { apartment, setFlatPhoto } = useFlat()
  const url = useFlatPhoto(apartment?.photo)
  const adapter = useMemo<UploadAdapter<string>>(
    () => ({
      name: 'supabase-flat-photo',
      upload: async ({ file }) => {
        const err = await setFlatPhoto(file)
        if (err) throw new Error(err)
        return 'ok'
      },
    }),
    [setFlatPhoto],
  )
  return (
    <>
      <Lead>Your flatmates see it on the flat name at the top. Only people in the flat can see it.</Lead>
      <Card>
        <CardContent className="py-5">
          <AvatarUpload<string>
            adapter={adapter}
            src={url}
            size={640}
            outputType="image/jpeg"
            removable
            previewLabel="Change flat photo"
            cropTitle="Crop the flat photo"
            hint="A photo of the building, the door or all of you."
            fallback={<House className="size-8" aria-hidden />}
            onChange={(item) => {
              if (!item) void setFlatPhoto(null)
            }}
          />
        </CardContent>
      </Card>
    </>
  )
}

export function Appearance() {
  const [theme, setTheme] = useTheme()
  return (
    <>
      <Lead>Rota is light unless you pick Dark. Phone follows your phone’s own setting.</Lead>
      <SegmentedControl
        aria-label="Appearance"
        stretch
        value={theme}
        onValueChange={setTheme}
        options={[
          { value: 'light', label: <span className="inline-flex items-center gap-1.5"><Sun className="size-4 shrink-0" aria-hidden /> Light</span> },
          { value: 'dark', label: <span className="inline-flex items-center gap-1.5"><Moon className="size-4 shrink-0" aria-hidden /> Dark</span> },
          { value: 'system', label: <span className="inline-flex items-center gap-1.5"><Smartphone className="size-4 shrink-0" aria-hidden /> Phone</span> },
        ]}
      />
    </>
  )
}

export function SoundsAndVibration() {
  const feedback = useFeedbackPrefs()
  return (
    <>
      <Lead>A little buzz when you tick a chore off, and a soft ding if you turn Sound on. Just for this phone.</Lead>
      <Card>
        <CardContent className="flex flex-col divide-y py-1">
          {(
            [
              { id: 'haptics', icon: Vibrate, title: 'Vibration', note: 'iPhones need iOS 18 or newer' },
              { id: 'sound', icon: Volume2, title: 'Sound', note: 'Quiet when your phone is on silent' },
            ] as const
          ).map(({ id, icon: Icon, title, note }) => (
            <label key={id} className="flex min-h-14 cursor-pointer items-center gap-3 py-2">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground">
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{title}</span>
                <span className="block text-sm text-muted-foreground">{note}</span>
              </span>
              <Switch
                checked={feedback[id]}
                aria-label={title}
                onCheckedChange={(on) => {
                  setFeedbackPrefs({ [id]: on })
                  if (on) previewFeedback(id)
                }}
              />
            </label>
          ))}
        </CardContent>
      </Card>
    </>
  )
}

export function Profile() {
  const { user, updateUser, changePin } = useFlat()
  const [oldPin, setOldPin] = useState('')
  const [pin, setPin] = useState('')
  const [pinError, setPinError] = useState(false)
  const [saved, setSaved] = useState(false)
  if (!user) return null
  return (
    <Card>
      <CardContent className="flex flex-col gap-5 py-5">
        <AvatarUpload<string>
          adapter={avatarAdapter}
          src={user.avatar_url}
          onChange={(item) => void updateUser({ avatar_url: item ? (item.result ?? null) : null })}
        />
        <form
          className="flex flex-col gap-2"
          onSubmit={async (e) => {
            e.preventDefault()
            if (oldPin.length !== 4 || pin.length !== 4) return
            const ok = await changePin(oldPin, pin)
            setPinError(!ok)
            setSaved(ok)
            if (ok) {
              setOldPin('')
              setPin('')
            }
          }}
        >
          <div className="flex flex-col items-center gap-4">
            <div className="flex flex-col items-center gap-2">
              <Label htmlFor="old-pin">Current PIN</Label>
              <OtpInput
                id="old-pin"
                length={4}
                mask
                value={oldPin}
                status={pinError ? 'error' : 'idle'}
                onValueChange={(v) => {
                  setOldPin(v)
                  setSaved(false)
                  setPinError(false)
                }}
              />
            </div>
            <div className="flex flex-col items-center gap-2">
              <Label htmlFor="new-pin">New 4-digit PIN</Label>
              <OtpInput
                id="new-pin"
                length={4}
                mask
                value={pin}
                onValueChange={(v) => {
                  setPin(v)
                  setSaved(false)
                  setPinError(false)
                }}
              />
            </div>
          </div>
          {pinError && <p className="text-sm text-destructive">Your current PIN doesn’t match.</p>}
          <Button type="submit" size="lg" className="h-12" disabled={oldPin.length !== 4 || pin.length !== 4}>
            {saved ? 'PIN changed' : 'Change PIN'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

const LEAVE_REASONS = ['Moving out', 'Not using it', 'Too complicated', 'Missing something', 'Privacy', 'Something else']

/** Delete apartment (its creator only) or delete account. Deleting an account first asks why (optional), then for the PIN. */
export function DeleteConfirm({ what, onCancel }: { what: 'apartment' | 'account'; onCancel: () => void }) {
  const { apartment, user, deleteAccount, deleteApartment } = useFlat()
  const [step, setStep] = useState<'why' | 'pin'>(what === 'account' ? 'why' : 'pin')
  const [reason, setReason] = useState<string>()
  const [note, setNote] = useState('')
  if (!apartment || !user) return null
  const isCreator = apartment.admin_id === user.id
  const text =
    what === 'apartment'
      ? `This deletes ${apartment.name} for everyone: chores, history, shopping and money. Flatmates stay signed up but leave the apartment.`
      : isCreator
        ? 'This deletes your account and your history. Your apartment passes to another flatmate, or is deleted if you live there alone.'
        : 'This deletes your account and takes you out of the apartment and every chore rotation.'

  if (step === 'why')
    return (
      <FeedbackForm
        title="Before you go"
        text="Why are you deleting your account? It’s optional and doesn’t include your name."
        reasons={LEAVE_REASONS}
        reason={reason}
        onReasonChange={setReason}
        comment={note}
        onCommentChange={setNote}
        onSkip={() => {
          setReason(undefined)
          setNote('')
          setStep('pin')
        }}
        onContinue={() => setStep('pin')}
      />
    )

  return (
    <PinConfirm
      icon={what === 'apartment' ? Trash2 : UserX}
      tone="danger"
      title={what === 'apartment' ? `Delete ${apartment.name}?` : 'Delete your account?'}
      text={`${text} This can’t be undone.`}
      confirmLabel={what === 'apartment' ? 'Delete apartment' : 'Delete account'}
      cancelLabel={what === 'account' ? 'Back' : 'Keep it'}
      onCancel={what === 'account' ? () => setStep('why') : onCancel}
      onConfirm={(pin) => (what === 'apartment' ? deleteApartment(pin) : deleteAccount(pin, { reason, note }))}
    />
  )
}
