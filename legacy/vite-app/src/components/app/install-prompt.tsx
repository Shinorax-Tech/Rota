import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Download, EllipsisVertical, Plus, Share, Smartphone } from 'lucide-react'
import { Logo, Wordmark } from '@/components/app/brand'
import { Button } from '@/components/ui/button'
import { useTourShowing } from '@/lib/tour'
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'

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
  // Wait until the welcome tour is closed
  const tour = useTourShowing()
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
    if (!canInstall || tour || sessionStorage.getItem(DISMISSED)) return
    const t = setTimeout(() => setShow(true), 1500)
    return () => clearTimeout(t)
  }, [canInstall, tour])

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
      <Drawer open={show} onOpenChange={(o) => (o ? setShow(true) : close())}>
        <DrawerContent>
          <div className="mx-auto w-full max-w-md">
            <DrawerHeader className="justify-items-center text-center">
              <Logo className="size-16 drop-shadow-lg" />
              <DrawerTitle className="mt-3 flex items-center justify-center gap-2 text-xl">
                <span className="font-light">Add</span> <Wordmark className="h-8" /> <span className="font-light">to your home screen</span>
              </DrawerTitle>
              <DrawerDescription>It opens full screen like an app, right from your phone’s home screen.</DrawerDescription>
            </DrawerHeader>

            {ios ? (
              <ol className="flex flex-col gap-3 px-4">
                <Step n={1} icon={<Share className="size-5" />}>
                  Tap the <b>Share</b> button in Safari’s toolbar
                </Step>
                <Step n={2} icon={<Plus className="size-5" />}>
                  Scroll down and tap <b>Add to Home Screen</b>
                </Step>
                <Step n={3} icon={<span className="text-sm font-semibold">Add</span>}>
                  Tap <b>Add</b> in the top corner
                </Step>
              </ol>
            ) : !deferred ? (
              // Android without the one-tap install (e.g. a private tab): the manual way
              <ol className="flex flex-col gap-3 px-4">
                <Step n={1} icon={<EllipsisVertical className="size-5" />}>
                  Tap the <b>⋮</b> menu in the top corner of Chrome
                </Step>
                <Step n={2} icon={<Smartphone className="size-5" />}>
                  Tap <b>Add to Home screen</b> or <b>Install app</b>
                </Step>
                <Step n={3} icon={<span className="text-sm font-semibold">Add</span>}>
                  Tap <b>Install</b> to confirm
                </Step>
              </ol>
            ) : null}

            <DrawerFooter>
              {!ios && deferred && (
                <Button size="lg" className="h-12" onClick={() => void install()}>
                  <Download className="mr-2 size-4" /> Install Rota
                </Button>
              )}
              <Button variant={ios || !deferred ? 'default' : 'ghost'} size="lg" className="h-12" onClick={close}>
                {ios || !deferred ? 'Got it' : 'Not now'}
              </Button>
            </DrawerFooter>
          </div>
        </DrawerContent>
      </Drawer>
    </Ctx.Provider>
  )
}

function Step({ n, icon, children }: { n: number; icon: ReactNode; children: ReactNode }) {
  const blob = ['blob-sun', 'blob-lavender', 'blob-pink'][n - 1]
  return (
    <li className="flex items-center gap-3 rounded-2xl border bg-background p-3">
      <span className={`blob ${blob} grid size-11 shrink-0 place-items-center rounded-xl`}>{icon}</span>
      <span className="text-sm">
        <span className="mr-1 text-muted-foreground">{n}.</span>
        {children}
      </span>
    </li>
  )
}
