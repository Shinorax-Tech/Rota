import { useEffect, useRef, useSyncExternalStore } from 'react'
import { formatDistanceToNowStrict } from 'date-fns'
import { useFlat } from './store'
import type { Member, Presence } from './types'

/**
 * Home / Out. Information for the flatmates only: the chore rota never reads it.
 *
 * Location is optional and stays on this phone. When someone switches it on, they save
 * their home spot once (while at home). Each time Rota opens or comes back to the
 * front, the phone compares where it is with that spot and sends only "home" or "out".
 * A web app can't follow location in the background, so between opens the status is
 * whatever was last set, and the one-tap picker is always there.
 */

const KEY = 'rota:presence-location'
/** Inside this many metres of the saved spot counts as home */
export const HOME_RADIUS = 150
/** Readings less precise than this are ignored rather than guessed from */
const MAX_ACCURACY = 400

type Spot = { lat: number; lng: number }
type LocationPrefs = { on: boolean; home?: Spot }

export const PRESENCE_LABEL: Record<Presence, string> = { home: 'Home', out: 'Out', on_way: 'On the way home' }

let listeners: Array<() => void> = []
let cached: LocationPrefs | null = null
const read = (): LocationPrefs => {
  if (cached) return cached
  try {
    cached = JSON.parse(localStorage.getItem(KEY) ?? '') as LocationPrefs
  } catch {
    cached = { on: false }
  }
  return cached
}
const write = (p: LocationPrefs) => {
  cached = p
  localStorage.setItem(KEY, JSON.stringify(p))
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.push(l)
  return () => {
    listeners = listeners.filter((x) => x !== l)
  }
}

export const useLocationPrefs = () => useSyncExternalStore(subscribe, read)

export const locationSupported = () => typeof navigator !== 'undefined' && 'geolocation' in navigator

/** Metres between two points (haversine) */
export function distance(a: Spot, b: Spot) {
  const R = 6371000
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

function here(maximumAge = 60_000): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15_000, maximumAge }),
  )
}

/** Words for a failed location request */
export function locationError(e: unknown) {
  const code = (e as GeolocationPositionError)?.code
  if (code === 1) return 'Location is blocked for Rota. Allow it in your browser or phone settings, then try again.'
  if (code === 3) return 'Finding your location took too long. Try again outside or near a window.'
  return 'Your location couldn’t be found right now. Try again in a moment.'
}

/** Save where I am now as home and switch the location check on. Returns an error message or null */
export async function saveHomeSpot(): Promise<string | null> {
  if (!locationSupported()) return 'This browser can’t share your location.'
  try {
    const pos = await here(0)
    if (pos.coords.accuracy > MAX_ACCURACY) return 'Your location is too rough right now to save it. Try again in a moment.'
    write({ on: true, home: { lat: pos.coords.latitude, lng: pos.coords.longitude } })
    return null
  } catch (e) {
    return locationError(e)
  }
}

export const setLocationOn = (on: boolean) => write({ ...read(), on })
export const forgetHomeSpot = () => write({ on: false })

/** Home or out from where the phone is now, or null when it can't tell */
async function checkLocation(): Promise<Presence | null> {
  const prefs = read()
  if (!prefs.on || !prefs.home || !locationSupported()) return null
  try {
    const pos = await here()
    if (pos.coords.accuracy > MAX_ACCURACY) return null
    return distance(prefs.home, { lat: pos.coords.latitude, lng: pos.coords.longitude }) <= HOME_RADIUS ? 'home' : 'out'
  } catch {
    return null
  }
}

/** Mounted once by the app shell: when location is on, update my status each time Rota opens */
export function useAutoPresence() {
  const { me, setPresence } = useFlat()
  const prefs = useLocationPrefs()
  // The latest status and setter, read when the check finishes (it can take a few seconds)
  const latest = useRef({ current: me?.presence, setPresence })
  useEffect(() => {
    latest.current = { current: me?.presence, setPresence }
  })
  useEffect(() => {
    if (!me || !prefs.on || !prefs.home) return
    const run = async () => {
      const next = await checkLocation()
      if (next && next !== latest.current.current) await latest.current.setPresence(next)
    }
    void run()
    const onVisible = () => document.visibilityState === 'visible' && void run()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
    // Only re-arm when the person or the setting changes, not on every status change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id, prefs.on, prefs.home])
}

/** "Home · 20m ago", or "No status yet" */
export function presenceText(m: Pick<Member, 'presence' | 'presenceAt'>) {
  if (!m.presence) return 'No status yet'
  if (!m.presenceAt) return PRESENCE_LABEL[m.presence]
  const ago =
    Date.now() - m.presenceAt < 60_000
      ? 'just now'
      : `${formatDistanceToNowStrict(m.presenceAt)
          .replace(/ minutes?/, 'm')
          .replace(/ hours?/, 'h')
          .replace(/ days?/, 'd')
          .replace(/ months?/, 'mo')} ago`
  return `${PRESENCE_LABEL[m.presence]} · ${ago}`
}
