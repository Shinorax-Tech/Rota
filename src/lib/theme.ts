import { useSyncExternalStore } from 'react'

/** Light, dark, or follow the phone's own setting (the default) */
export type ThemeChoice = 'system' | 'light' | 'dark'

const KEY = 'rota:theme'
const media = () => window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

export function getTheme(): ThemeChoice {
  const v = localStorage.getItem(KEY)
  return v === 'light' || v === 'dark' ? v : 'system'
}

/** Puts the class on <html> and colours the phone's status bar to match (public/theme.js does this before first paint) */
function apply() {
  const pick = getTheme()
  const dark = pick === 'dark' || (pick === 'system' && media().matches)
  const root = document.documentElement
  // Switching shouldn't animate every colour on the page at once
  root.classList.add('theme-switching')
  root.classList.toggle('dark', dark)
  root.style.colorScheme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0d0a14' : '#ffffff')
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')))
}

export function setTheme(choice: ThemeChoice) {
  if (choice === 'system') localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, choice)
  apply()
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

/** The current choice, kept in step with the phone switching between light and dark */
export function useTheme(): [ThemeChoice, (c: ThemeChoice) => void] {
  return [useSyncExternalStore(subscribe, getTheme), setTheme]
}

/** Follow the phone switching between light and dark (e.g. at sunset) while Rota is open */
export function followSystemTheme() {
  media().addEventListener('change', apply)
}
