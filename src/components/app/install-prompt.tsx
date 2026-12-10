import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

// The sheet (and its drawer library) is only downloaded when it's about to open
const loadSheet = () => import('@/components/app/install-sheet')
const InstallSheet = lazy(() => loadSheet().then((m) => ({ default: m.InstallSheet })))

/** Chrome/Android's install event (not in the TS DOM types) */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

// Closed during this visit; it shows again next time the app is opened in the browser
const DISMISSED = 'rota:install-dismissed'

// The install event can fire before React mounts, so catch it at module load
let deferred: InstallEvent | null = null
const listeners = new Set<() => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as InstallEvent
    listeners.forEach((l) => l())
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    listeners.forEach((l) => l())
  })
}

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

// iPadOS reports itself as a Mac, so also check for touch
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)

/** Android Chrome can tell us when Rota is already installed (needs related_applications in the manifest) */
async function installedElsewhere() {
  const nav = navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> }
  try {
    return ((await nav.getInstalledRelatedApps?.()) ?? []).length > 0
  } catch {
    return false
  }
}

type InstallCtx = { canInstall: boolean; open: () => void; showing: boolean }
const Ctx = createContext<InstallCtx>({ canInstall: false, open: () => {}, showing: false })
export const useInstall = () => useContext(Ctx)

/** Wraps the app: shows the "add Rota to your home screen" sheet on a first visit */
export function InstallProvider({ children }: { children: ReactNode }) {
  const [, rerender] = useState(0)
  const [show, setShow] = useState(false)
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    if (show) setMounted(true)
  }, [show])
  const [installed, setInstalled] = useState(false)
  const ios = isIOS()
  const standalone = isStandalone()
  // Every visit in the browser, iPhone or Android; never inside the installed app
  // (desktop browsers only when they offer a one-tap install)
  const canInstall = !standalone && !installed && (ios || /Android/i.test(navigator.userAgent) || !!deferred)

  useEffect(() => {
    if (!standalone && !ios) void installedElsewhere().then(setInstalled)
  }, [standalone, ios])

  useEffect(() => {
    const l = () => rerender((n) => n + 1)
    listeners.add(l)
    return () => void listeners.delete(l)
  }, [])

  // Each visit: open after a short pause, unless closed earlier in this visit
  useEffect(() => {
    if (!canInstall || sessionStorage.getItem(DISMISSED)) return
    void loadSheet()
    const t = setTimeout(() => setShow(true), 1500)
    return () => clearTimeout(t)
  }, [canInstall])

  const close = useCallback(() => {
    sessionStorage.setItem(DISMISSED, '1')
    setShow(false)
  }, [])

  const install = async () => {
    if (!deferred) return
    await deferred.prompt()
    await deferred.userChoice
    deferred = null
    close()
  }

  return (
    <Ctx.Provider value={{ canInstall, open: () => setShow(true), showing: show }}>
      {children}
      {mounted && (
        <Suspense fallback={null}>
          <InstallSheet open={show} ios={ios} canOneTap={!!deferred} onOpen={() => setShow(true)} onClose={close} onInstall={() => void install()} />
        </Suspense>
      )}
    </Ctx.Provider>
  )
}
