import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { useInstall } from '@/components/app/install-prompt'
import { pushState, resyncPush, turnOffPush, turnOnPush, type PushState } from '@/lib/push'
import { useFlat } from '@/lib/store'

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

// The sheet (and its drawer library) is only downloaded when it's about to open
const loadSheet = () => import('@/components/app/reminders-sheet')
const RemindersSheet = lazy(() => loadSheet().then((m) => ({ default: m.RemindersSheet })))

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
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    if (push.state !== 'off' || install.showing) return
    const last = Number(localStorage.getItem(ASKED_KEY) ?? 0)
    if (Date.now() - last < ASK_AGAIN_MS) return
    void loadSheet()
    const t = setTimeout(() => {
      setMounted(true)
      setOpen(true)
    }, 1800)
    return () => clearTimeout(t)
  }, [push.state, install.showing, ASKED_KEY])

  const close = () => {
    localStorage.setItem(ASKED_KEY, String(Date.now()))
    setOpen(false)
  }

  if (!mounted) return null
  return (
    <Suspense fallback={null}>
      <RemindersSheet open={open} onOpen={() => setOpen(true)} onClose={close} turnOn={push.turnOn} />
    </Suspense>
  )
}
