import { useMemo } from 'react'
import { ArrowLeftRight, CalendarCheck, MessagesSquare, PartyPopper, ShoppingBasket, SmilePlus, UserPlus, Users, Wallet } from 'lucide-react'
import { SettingsSwitches, type NotificationSetting, type SettingsValue } from '@/components/settings-switches'
import { usePush } from '@/components/app/reminders'
import { useFlat } from '@/lib/store'
import { DEFAULT_PREFS, type NotifyKind, type NotifyPrefs } from '@/lib/types'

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

/** Notification switches on the House tab (21st Notification Settings Switches) */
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
