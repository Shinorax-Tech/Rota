import { useSyncExternalStore } from 'react'

/** Whether the welcome tour is on screen, so the install and notification sheets wait for it */
let showing = false
const listeners = new Set<() => void>()

export function setTourShowing(v: boolean) {
  if (showing === v) return
  showing = v
  listeners.forEach((l) => l())
}

export const useTourShowing = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    () => showing,
  )

/** The flat menu's "Show the welcome tour" asks the app shell to open it */
export const replayTour = () => window.dispatchEvent(new Event('rota:replay-tour'))
