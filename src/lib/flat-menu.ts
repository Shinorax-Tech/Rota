import { useSyncExternalStore } from 'react'

/**
 * The flat menu (behind the flat name at the top right) is drawn once by the app shell.
 * Anything can open it, optionally straight on one panel, e.g. 'requests'.
 */
type MenuState = { open: boolean; panel: string | null }
let state: MenuState = { open: false, panel: null }
const listeners = new Set<() => void>()
const set = (next: MenuState) => {
  state = next
  listeners.forEach((l) => l())
}

export const openFlatMenu = (panel: string | null = null) => set({ open: true, panel })
export const closeFlatMenu = () => set({ ...state, open: false })
export const setFlatMenuPanel = (panel: string | null) => set({ ...state, panel })

export const useFlatMenu = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    () => state,
  )
