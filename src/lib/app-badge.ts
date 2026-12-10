import { useEffect } from 'react'
import { startOfISOWeek, startOfDay } from 'date-fns'
import { isDone, itemsForWeek } from './rotation'
import type { FlatState } from './types'

/** My jobs this week that are due today or already late and not ticked yet */
export function openToday(state: FlatState, myId: string, now = new Date()) {
  const today = startOfDay(now)
  return itemsForWeek(state, startOfISOWeek(now)).filter((i) => i.assignee === myId && !isDone(i) && i.date <= today)
}

type BadgeNavigator = Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }

/** Show the number on the home screen icon (iPhone 16.4+, Android, Windows, macOS). Silent where unsupported. */
export function setBadge(n: number) {
  const nav = navigator as BadgeNavigator
  if (!nav.setAppBadge) return
  void (n > 0 ? nav.setAppBadge(n) : nav.clearAppBadge?.())?.catch(() => {})
}

/** Keep the icon badge in step with what's left for me today */
export function useAppBadge(state: FlatState, myId?: string) {
  useEffect(() => {
    if (!myId) return setBadge(0)
    const update = () => setBadge(openToday(state, myId).length)
    update()
    // Recount after midnight or when the app comes back to the front
    const onShow = () => document.visibilityState === 'visible' && update()
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [state, myId])
}
