import { supabase } from './supabase'

/** Public half of the push key pair (the private half lives only in Supabase).
 *  The test deploy sets VITE_VAPID_PUBLIC_KEY to its own project's key; production uses the default. */
export const VAPID_PUBLIC_KEY =
  import.meta.env.VITE_VAPID_PUBLIC_KEY || 'BCpiUqBcerqDdQatG8_DnZ8UTcMifH6QmmmcX9voQMAVt-_mc2qYfagrr0yjW_JgkoN0BiroMK2fQLzrnTCzAZg'

export type PushEvent =
  | { kind: 'join_request'; id: string }
  | { kind: 'swap' | 'reaction' | 'shopping' | 'expense' | 'chat'; flat: string; id: string }
  | { kind: 'member_joined'; flat: string; user: string }
  | { kind: 'finished'; flat: string; user: string; week: string }

/** Ask the push sender to tell the right people. Fire-and-forget: the app works without it. */
export function notify(event: PushEvent) {
  void supabase.functions.invoke('rota-push', { body: event }).catch(() => {})
}

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

export type PushState = 'unsupported' | 'needs-install' | 'blocked' | 'off' | 'on'

async function registration() {
  return (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'))
}

export async function pushState(): Promise<PushState> {
  // iPhone only allows push for apps added to the home screen
  if (isIos() && !isStandalone()) return 'needs-install'
  if (!pushSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  return sub && Notification.permission === 'granted' ? 'on' : 'off'
}

const keyBytes = (b64: string) => {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}

/** Must run from a tap (browsers only show the permission prompt then) */
export async function turnOnPush(userId: string): Promise<PushState> {
  if (!pushSupported()) return isIos() ? 'needs-install' : 'unsupported'
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off'
  const reg = await registration()
  await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }))
  const { error } = await supabase.rpc('save_push_sub', { p_user_id: userId, p_sub: sub.toJSON() })
  if (error) throw new Error('Reminders could not be saved yet. Try again in a moment.')
  return 'on'
}

/**
 * A phone that already allowed notifications keeps its subscription across sign-ups,
 * reinstalls and account changes. Save it for whoever is signed in now, so the
 * reminders reach the right account without asking again.
 */
export async function resyncPush(userId: string) {
  if (!pushSupported() || Notification.permission !== 'granted') return
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (sub) await supabase.rpc('save_push_sub', { p_user_id: userId, p_sub: sub.toJSON() })
}

export async function turnOffPush() {
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await supabase.rpc('delete_push_sub', { p_endpoint: sub.endpoint })
  await sub.unsubscribe()
}
