import { useEffect, useState } from 'react'
import { Check, Copy, Download, LogOut, Moon, Share2, ShieldCheck, Smartphone, Sparkles, Sun, Vibrate, Volume2, X } from 'lucide-react'
import { AvatarUpload } from '@/components/avatar-upload'
import { FlatInfoBoard } from '@/components/app/flat-info'
import { useInstall } from '@/components/app/install-prompt'
import { MemberAvatar } from '@/components/app/member-avatar'
import { NotificationSettings } from '@/components/app/reminders'
import { Headline, ScreenHeader } from '@/components/app/screen-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { MessageLoading } from '@/components/ui/message-loading'
import { OtpInput } from '@/components/ui/otp-input'
import { DestructiveButton } from '@/components/ui/destructive-button'
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { Switch } from '@/components/ui/switch'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useTheme } from '@/lib/theme'
import { useFlat } from '@/lib/store'
import { replayTour } from '@/lib/tour'
import { previewFeedback, setFeedbackPrefs, useFeedbackPrefs } from '@/lib/feedback'
import { avatarAdapter, supabase } from '@/lib/supabase'

export const inviteLink = (id: string) => `${location.origin}${location.pathname}?join=${id}`

/** Only the Rota admin sees the link to /admin (the database answers, so nothing here grants access) */
function usePlatformAdmin(userId?: string) {
  const [yes, setYes] = useState(false)
  useEffect(() => {
    if (!userId) return
    let live = true
    supabase.rpc('is_platform_admin').then(({ data, error }) => live && setYes(!error && data === true))
    return () => {
      live = false
    }
  }, [userId])
  return yes
}

export function HouseScreen() {
  const { state, me, user, apartment, isAdmin, requests, answerRequest, setAway, setRole, updateUser, changePin, logout } = useFlat()
  const [oldPin, setOldPin] = useState('')
  const [pin, setPin] = useState('')
  const [pinError, setPinError] = useState(false)
  const [saved, setSaved] = useState(false)
  const [copied, setCopied] = useState<'id' | 'link' | null>(null)
  const [answering, setAnswering] = useState<string | null>(null)
  const install = useInstall()
  const [theme, setTheme] = useTheme()
  const feedback = useFeedbackPrefs()
  const platformAdmin = usePlatformAdmin(user?.id)
  if (!apartment || !user) return <></>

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
    <div className="flex flex-col gap-5">
      <ScreenHeader />
      <Headline light="Your home," bold={apartment.name} />

      {isAdmin && requests.length > 0 && (
        <Card className="border-[#f9a8d4]/40">
          <CardHeader>
            <CardTitle className="text-base">Join requests</CardTitle>
            <CardDescription>These people asked to join using the apartment ID.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col divide-y pt-0">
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

      <FlatInfoBoard />

      <div className="blob blob-lavender rounded-[1.75rem] p-5">
        <span className="rounded-full bg-white/60 px-2.5 py-1 text-[11px] font-semibold">Invite flatmates</span>
        <button onClick={() => void copy('id')} className="mt-4 flex w-full items-center justify-between text-left">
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

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Who’s home</CardTitle>
          <CardDescription>Switch someone to Away and the chores rotate between the rest. Admins accept join requests and can make others admin.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col divide-y pt-0">
          {state.members.map((m) => (
            <div key={m.id} className="flex items-center gap-3 py-3">
              <MemberAvatar member={m} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {m.name} {m.id === me?.id && <span className="text-sm font-normal text-muted-foreground">(you)</span>}
                </p>
                <p className="text-sm text-muted-foreground">{m.away ? 'Away' : 'Home'}</p>
              </div>
              {m.role === 'admin' || m.id === apartment.admin_id ? (
                isAdmin && m.id !== apartment.admin_id && m.id !== me?.id ? (
                  <Button variant="ghost" size="xs" onClick={() => void setRole([m.id], 'member')} aria-label={`Remove ${m.name} as admin`}>
                    <Badge variant="secondary">Admin</Badge>
                    <X className="size-3.5" />
                  </Button>
                ) : (
                  <Badge variant="secondary">Admin</Badge>
                )
              ) : (
                isAdmin && (
                  <Button variant="outline" size="xs" onClick={() => void setRole([m.id], 'admin')}>
                    Make admin
                  </Button>
                )
              )}
              <Switch checked={!m.away} aria-label={`${m.name} is home`} onCheckedChange={(home) => void setAway(m.id, !home)} />
            </div>
          ))}
          {isAdmin && state.members.some((m) => m.role !== 'admin' && m.id !== apartment.admin_id) && (
            <div className="pt-3">
              <Button variant="outline" className="w-full" onClick={() => void setRole(state.members.map((m) => m.id), 'admin')}>
                <ShieldCheck className="mr-2 size-4" /> Make everyone admin
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <NotificationSettings />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Appearance</CardTitle>
          <CardDescription>Rota is light unless you pick Dark. Phone follows your phone’s own setting.</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Sounds and vibration</CardTitle>
          <CardDescription>A little buzz when you tick a chore off, and a soft ding if you turn Sound on. Just for this phone.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col divide-y pt-0">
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

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Your profile</CardTitle>
          <CardDescription>@{user.username}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 pt-0">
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

      {install.canInstall && (
        <Button variant="outline" size="lg" onClick={install.open}>
          <Download className="mr-2 size-4" /> Add Rota to your home screen
        </Button>
      )}

      <Button variant="outline" size="lg" onClick={replayTour}>
        <Sparkles className="mr-2 size-4" /> Show the welcome tour again
      </Button>

      {platformAdmin && (
        <Button variant="outline" size="lg" asChild>
          <a href="/admin">
            <ShieldCheck className="mr-2 size-4" /> Admin portal
          </a>
        </Button>
      )}

      <Button variant="outline" size="lg" onClick={logout}>
        <LogOut className="mr-2 size-4" /> Log out
      </Button>

      <DangerZone isCreator={apartment.admin_id === user.id} apartmentName={apartment.name} />
    </div>
  )
}

/** Delete apartment (its creator only) and delete account, each confirmed with the PIN */
function DangerZone({ isCreator, apartmentName }: { isCreator: boolean; apartmentName: string }) {
  const { deleteAccount, deleteApartment } = useFlat()
  const [what, setWhat] = useState<'apartment' | 'account' | null>(null)
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const open = (w: 'apartment' | 'account') => {
    setPin('')
    setError(null)
    setWhat(w)
  }
  const text =
    what === 'apartment'
      ? `This deletes ${apartmentName} for everyone: chores, history, shopping and money. Flatmates stay signed up but leave the apartment.`
      : isCreator
        ? 'This deletes your account and your history. Your apartment passes to another flatmate, or is deleted if you live there alone.'
        : 'This deletes your account and takes you out of the apartment and every chore rotation.'

  return (
    <>
      <div className="flex flex-col items-center gap-1 pt-2">
        {isCreator && <DestructiveButton onClick={() => open('apartment')}>Delete apartment</DestructiveButton>}
        <DestructiveButton onClick={() => open('account')}>Delete account</DestructiveButton>
      </div>
      <Drawer open={!!what} onOpenChange={(o) => !o && !busy && setWhat(null)}>
        <DrawerContent>
          <div className="mx-auto w-full max-w-md">
            <DrawerHeader className="text-center">
              <DrawerTitle>{what === 'apartment' ? `Delete ${apartmentName}?` : 'Delete your account?'}</DrawerTitle>
              <DrawerDescription>{text} This can’t be undone.</DrawerDescription>
            </DrawerHeader>
            <form
              className="flex flex-col items-center gap-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
              onSubmit={async (e) => {
                e.preventDefault()
                if (pin.length !== 4 || !what) return
                setBusy(true)
                const err = what === 'apartment' ? await deleteApartment(pin) : await deleteAccount(pin)
                setBusy(false)
                if (err) return setError(err)
                setWhat(null)
              }}
            >
              <Label htmlFor="danger-pin">Type your PIN to confirm</Label>
              <OtpInput id="danger-pin" length={4} mask value={pin} status={error ? 'error' : 'idle'} message={error ?? undefined} onValueChange={(v) => {
                setPin(v)
                setError(null)
              }} />
              <Button type="submit" size="lg" variant="destructive" className="h-12 w-full" disabled={pin.length !== 4 || busy}>
                {busy ? <MessageLoading /> : what === 'apartment' ? 'Delete apartment' : 'Delete account'}
              </Button>
              <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={() => setWhat(null)}>
                Keep it
              </Button>
            </form>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  )
}
