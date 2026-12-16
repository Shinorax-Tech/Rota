import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeftRight, CalendarCheck, MessagesSquare, PartyPopper, ShoppingBasket, SmilePlus, UserPlus, Users, Wallet } from 'lucide-react'
import { SettingsSwitches, type NotificationSetting, type SettingsValue } from '@/components/settings-switches'
import { useInstall } from '@/components/app/install-prompt'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import { VerifyIdentity3 } from '@/components/ui/verify-identity-3'
import { pushState, resyncPush, turnOffPush, turnOnPush, type PushState } from '@/lib/push'
import { useFlat } from '@/lib/store'
import { useTourShowing } from '@/lib/tour'
import { DEFAULT_PREFS, type NotifyKind, type NotifyPrefs } from '@/lib/types'

/** When we last asked this account; we ask again after a few days, not on every open */
const askedKey = (userId?: string) => `rota:reminders-asked:${userId ?? ''}`
const ASK_AGAIN_MS = 4 * 86400000

export function usePush() {
  const { user } = useFlat()
  const [state, setState] = useState<PushState | 'loading'>('loading')
  const refresh = useCallback(() => void pushState().then(setState), [])
  useEffect(refresh, [refresh])
  // Already allowed on this phone (e.g. an earlier account or install): link it to this account
  useEffect(() => {
    if (state === 'on' && user) void resyncPush(user.id).catch(() => {})
  }, [state, user?.id])
  const turnOn = async () => {
    if (!user) return 'Not signed in'
    try {
      const next = await turnOnPush(user.id)
      setState(next)
      if (next === 'blocked') return 'Notifications are blocked for Rota. Allow them in your browser or phone settings.'
      if (next === 'needs-install') return 'Add Rota to your home screen first, then turn reminders on from there.'
      if (next !== 'on') return 'Reminders stay off for now.'
    } catch (e) {
      return (e as Error).message
    }
  }
  const turnOff = async () => {
    await turnOffPush()
    setState('off')
  }
  return { state, turnOn, turnOff, refresh }
}

/**
 * Pop-up when the app opens and notifications are off (21st Push Approval Card in a sheet).
 * Waits for the install sheet, skips iPhones that haven't added Rota to the home screen
 * (the install sheet covers that), and asks again only every few days.
 */
export function RemindersPopup() {
  const push = usePush()
  const install = useInstall()
  const { user } = useFlat()
  const ASKED_KEY = askedKey(user?.id)
  const tour = useTourShowing()
  const [open, setOpen] = useState(false)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (push.state !== 'off' || install.showing || tour) return
    const last = Number(localStorage.getItem(ASKED_KEY) ?? 0)
    if (Date.now() - last < ASK_AGAIN_MS) return
    const t = setTimeout(() => setOpen(true), 1800)
    return () => clearTimeout(t)
  }, [push.state, install.showing, tour, ASKED_KEY])

  const close = () => {
    localStorage.setItem(ASKED_KEY, String(Date.now()))
    setOpen(false)
  }

  return (
    <Drawer open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      <DrawerContent className="border-0 bg-transparent">
        <div className="mx-auto w-full max-w-md px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <DrawerTitle className="sr-only">Turn on notifications</DrawerTitle>
          <DrawerDescription className="sr-only">Get a nudge when a chore is yours and when the flat needs you.</DrawerDescription>
          <VerifyIdentity3
            title={done ? 'You’re all set' : 'Turn on notifications'}
            text="A nudge on the morning your chore is due, plus swaps, reactions, shopping and money. Pick what you want later under your flat’s name, top right."
            status={done ? 'Notifications are on for this phone' : asking ? 'Waiting for you to tap Allow…' : (error ?? 'Notifications are off')}
            waiting={asking}
            done={done}
            actionLabel="Turn on notifications"
            actionDisabled={asking}
            onAction={async () => {
              setAsking(true)
              setError(null)
              const problem = await push.turnOn()
              setAsking(false)
              if (problem) return setError(problem)
              setDone(true)
              setTimeout(close, 1400)
            }}
            dismissLabel="Not now"
            onDismiss={done ? undefined : close}
          />
        </div>
      </DrawerContent>
    </Drawer>
  )
}

const ROWS: Array<Omit<NotificationSetting, 'enabled'> & { id: NotifyKind }> = [
  { id: 'chores', title: 'Chore day', description: 'Morning nudge when a chore is yours', icon: CalendarCheck, tint: 'bg-[#fff3c4] text-[#b46a00]' },
  { id: 'chat', title: 'Flat chat', description: 'New messages in the group chat', icon: MessagesSquare, tint: 'bg-[#e4dcff] text-[#6d4ce0]' },
  { id: 'swaps', title: 'Swap requests', description: 'A flatmate asks you to take theirs', icon: ArrowLeftRight, tint: 'bg-[#ffd6ea] text-[#be185d]' },
  { id: 'finished', title: 'All done', description: 'A flatmate finishes their week’s jobs', icon: PartyPopper, tint: 'bg-[#d5fbea] text-[#0f766e]' },
  { id: 'reactions', title: 'Reactions', description: 'Someone reacts to what you did', icon: SmilePlus, tint: 'bg-[#e4dcff] text-[#6d4ce0]' },
  { id: 'shopping', title: 'Shopping list', description: 'Something new to buy', icon: ShoppingBasket, tint: 'bg-[#fff3c4] text-[#b46a00]' },
  { id: 'money', title: 'Money', description: 'New expenses you share, paybacks', icon: Wallet, tint: 'bg-[#d5fbea] text-[#0f766e]' },
  { id: 'members', title: 'New flatmates', description: 'Someone joins the house', icon: Users, tint: 'bg-[#ffd6ea] text-[#be185d]' },
  { id: 'joins', title: 'Join requests', description: 'Someone asks to join (admins)', icon: UserPlus, tint: 'bg-[#e4dcff] text-[#6d4ce0]' },
]

/** Notification switches in the flat menu (21st Notification Settings Switches) */
export function NotificationSettings() {
  const { state, me, put } = useFlat()
  const push = usePush()
  const prefs: NotifyPrefs = { ...DEFAULT_PREFS, ...state.prefs.find((p) => p.id === me?.id), id: me?.id ?? '' }
  const on = push.state === 'on' && prefs.master
  const key = ROWS.map((r) => (prefs[r.id] ? 1 : 0)).join('')
  const settings = useMemo(() => ROWS.map((r) => ({ ...r, enabled: prefs[r.id] })), [key])

  if (push.state === 'loading') return null
  const description =
    push.state === 'needs-install'
      ? 'Add Rota to your home screen to get these'
      : push.state === 'unsupported'
        ? 'This browser can’t show notifications'
        : push.state === 'blocked'
          ? 'Blocked in your browser settings'
          : 'Push notifications on this phone'

  return (
    <SettingsSwitches
      title="Notifications"
      description={description}
      pausedText={push.state === 'on' ? 'All notifications are paused.' : description}
      settings={settings}
      masterEnabled={on}
      showFrequency={false}
      onSave={async (v: SettingsValue) => {
        if (!me) return
        if (v.master && push.state !== 'on') {
          const problem = await push.turnOn()
          if (problem) return problem
        }
        if (!v.master && push.state === 'on') await push.turnOff()
        const next: NotifyPrefs = { ...prefs, id: me.id, master: v.master }
        for (const r of ROWS) next[r.id] = !!v.settings[r.id]
        await put('prefs', next)
      }}
    />
  )
}
