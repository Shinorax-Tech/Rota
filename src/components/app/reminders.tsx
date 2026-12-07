import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeftRight, CalendarCheck, UserPlus } from 'lucide-react'
import { SettingsSwitches, type NotificationSetting, type SettingsValue } from '@/components/settings-switches'
import { useInstall } from '@/components/app/install-prompt'
import { VerifyIdentity3 } from '@/components/ui/verify-identity-3'
import { pushState, turnOffPush, turnOnPush, type PushState } from '@/lib/push'
import { useFlat } from '@/lib/store'
import type { NotifyPrefs } from '@/lib/types'

const DISMISS_KEY = 'rota:reminders-dismissed'

export function usePush() {
  const { user } = useFlat()
  const [state, setState] = useState<PushState | 'loading'>('loading')
  const refresh = useCallback(() => void pushState().then(setState), [])
  useEffect(refresh, [refresh])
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

/** The "Turn on reminders" card on This week (21st Push Approval Card) */
export function RemindersPrompt() {
  const push = usePush()
  const install = useInstall()
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === '1')
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [justOn, setJustOn] = useState(false)

  if (push.state === 'loading' || push.state === 'unsupported') return null
  if (dismissed || (push.state === 'on' && !justOn)) return null

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, '1')
    setDismissed(true)
  }

  if (push.state === 'needs-install')
    return (
      <VerifyIdentity3
        title="Get chore reminders"
        text="iPhones only send reminders to apps on the home screen. Add Rota there, open it from the icon, and turn reminders on."
        status="Not on your home screen yet"
        actionLabel="Add Rota to home screen"
        onAction={install.open}
        onDismiss={dismiss}
      />
    )

  return (
    <VerifyIdentity3
      text="A nudge on the morning your chore is due, and when a flatmate asks you to swap."
      status={
        justOn
          ? 'Reminders are on for this phone'
          : asking
            ? 'Waiting for you to tap Allow…'
            : error ?? (push.state === 'blocked' ? 'Notifications are blocked in your settings' : 'Reminders are off')
      }
      waiting={asking}
      done={justOn}
      actionLabel={push.state === 'blocked' ? 'Try again' : 'Turn on reminders'}
      actionDisabled={asking}
      onAction={async () => {
        setAsking(true)
        setError(null)
        const problem = await push.turnOn()
        setAsking(false)
        if (problem) setError(problem)
        else {
          setJustOn(true)
          setTimeout(() => setJustOn(false), 4000)
        }
      }}
      onDismiss={justOn ? undefined : dismiss}
    />
  )
}

const ROWS: Array<Omit<NotificationSetting, 'enabled'> & { id: 'chores' | 'swaps' | 'joins' }> = [
  { id: 'chores', title: 'Chore day', description: 'Morning nudge when a chore is yours', icon: CalendarCheck, tint: 'bg-[#fff3c4] text-[#b46a00]' },
  { id: 'swaps', title: 'Swap requests', description: 'A flatmate asks you to take theirs', icon: ArrowLeftRight, tint: 'bg-[#ffd6ea] text-[#be185d]' },
  { id: 'joins', title: 'Join requests', description: 'Someone asks to join (admins)', icon: UserPlus, tint: 'bg-[#e4dcff] text-[#6d4ce0]' },
]

/** Notification switches on the House tab (21st Notification Settings Switches) */
export function NotificationSettings() {
  const { state, me, put } = useFlat()
  const push = usePush()
  const prefs: NotifyPrefs = state.prefs.find((p) => p.id === me?.id) ?? { id: me?.id ?? '', master: true, chores: true, swaps: true, joins: true }
  const on = push.state === 'on' && prefs.master
  const settings = useMemo(() => ROWS.map((r) => ({ ...r, enabled: prefs[r.id] })), [prefs.chores, prefs.swaps, prefs.joins]) // eslint-disable-line react-hooks/exhaustive-deps

  if (push.state === 'loading') return null
  const description =
    push.state === 'needs-install'
      ? 'Add Rota to your home screen to get these'
      : push.state === 'unsupported'
        ? 'This browser can’t show reminders'
        : push.state === 'blocked'
          ? 'Blocked in your browser settings'
          : 'Push reminders on this phone'

  return (
    <SettingsSwitches
      title="Reminders"
      description={description}
      pausedText={push.state === 'on' ? 'All reminders are paused.' : description}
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
        await put('prefs', { id: me.id, master: v.master, chores: !!v.settings.chores, swaps: !!v.settings.swaps, joins: !!v.settings.joins })
      }}
    />
  )
}
