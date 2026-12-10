import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { CalendarDays, Home, ListChecks, MessagesSquare, Repeat, Users, type LucideIcon } from 'lucide-react'
import { BottomNavBar } from '@/components/ui/bottom-nav-bar'
import { InstallProvider } from '@/components/app/install-prompt'
import { RemindersPopup } from '@/components/app/reminders'
import { RotaToaster } from '@/components/ui/toast1'
import { FlatProvider, useFlat } from '@/lib/store'
import { FullPageLoading } from '@/components/app/full-page-loading'
import { MessageLoading } from '@/components/ui/message-loading'
import { Badge } from '@/components/ui/badge'
import { ChatProvider, useChat } from '@/lib/chat'

// Each tab (and the sign-up screens) is its own download, so the app shell appears quickly.
// Once the first tab is showing, the others download quietly in the background (see
// usePrefetchTabs), so switching tabs is instant and works offline
const loadTabs = {
  week: () => import('@/screens/week'),
  calendar: () => import('@/screens/calendar'),
  chores: () => import('@/screens/chores'),
  chat: () => import('@/screens/chat'),
  together: () => import('@/screens/together'),
  house: () => import('@/screens/house'),
}
const WeekScreen = lazy(() => loadTabs.week().then((m) => ({ default: m.WeekScreen })))
const CalendarScreen = lazy(() => loadTabs.calendar().then((m) => ({ default: m.CalendarScreen })))
const ChoresScreen = lazy(() => loadTabs.chores().then((m) => ({ default: m.ChoresScreen })))
const TogetherScreen = lazy(() => loadTabs.together().then((m) => ({ default: m.TogetherScreen })))
const HouseScreen = lazy(() => loadTabs.house().then((m) => ({ default: m.HouseScreen })))
const SignedOut = lazy(() => import('@/screens/onboarding').then((m) => ({ default: m.SignedOut })))
const NoApartment = lazy(() => import('@/screens/onboarding').then((m) => ({ default: m.NoApartment })))
const ChatScreen = lazy(() => loadTabs.chat().then((m) => ({ default: m.ChatScreen })))
const AdminScreen = lazy(() => import('@/screens/admin').then((m) => ({ default: m.AdminScreen })))

/** Tells the service worker which app files are downloaded, so Rota can open offline */
function keepDownloadedFiles() {
  const urls = performance
    .getEntriesByType('resource')
    .map((r) => new URL(r.name).pathname)
    .filter((p) => p.startsWith('/assets/'))
  void navigator.serviceWorker?.ready.then((reg) => reg.active?.postMessage({ type: 'rota:keep', urls }))
}

/** After the first screen is up and the phone is idle, fetch the other tabs one by one */
function usePrefetchTabs() {
  useEffect(() => {
    // Respect Data Saver and very slow connections
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
    if (conn?.saveData || conn?.effectiveType === 'slow-2g') return
    let cancelled = false
    const idle = (cb: () => void) =>
      typeof requestIdleCallback === 'function' ? requestIdleCallback(cb, { timeout: 4000 }) : setTimeout(cb, 1500)
    idle(async () => {
      for (const load of Object.values(loadTabs)) {
        if (cancelled) return
        await load().catch(() => {})
      }
      keepDownloadedFiles()
    })
    return () => {
      cancelled = true
    }
  }, [])
}

/** rota-task.netlify.app/admin opens the admin portal (the database decides who may use it) */
const onAdminPage = () => location.pathname.replace(/\/+$/, '') === '/admin'

type Tab = { label: string; icon: LucideIcon; accent: string; screen: React.ComponentType<{ goTo: (i: number) => void }> }

// Active pill colours alternate the logo's amber and lavender
const tabs: Tab[] = [
  { label: 'Week', icon: ListChecks, accent: '#ffc94d', screen: WeekScreen },
  { label: 'Calendar', icon: CalendarDays, accent: '#b79cff', screen: CalendarScreen },
  { label: 'Chores', icon: Repeat, accent: '#ffc94d', screen: ChoresScreen },
  { label: 'Chat', icon: MessagesSquare, accent: '#b79cff', screen: ChatScreen },
  { label: 'Together', icon: Users, accent: '#ffc94d', screen: TogetherScreen },
  { label: 'House', icon: Home, accent: '#b79cff', screen: HouseScreen },
]
const CHAT = tabs.findIndex((t) => t.label === 'Chat')

/** The tab bar's items; the Chat icon carries the number of new messages */
const navItems = (unread: number) =>
  tabs.map(({ label, icon, accent }, i) => ({
    label,
    icon,
    accent,
    badge:
      i === CHAT && unread > 0 ? (
        <>
          <Badge className="absolute -top-2 -right-2.5 h-[18px] min-w-[18px] justify-center px-1 text-[0.6rem] leading-none ring-2 ring-white dark:ring-card">
            {unread > 99 ? '99+' : unread}
          </Badge>
          <span className="sr-only">, {unread} new</span>
        </>
      ) : undefined,
  }))

function Shell() {
  const { ready, user, apartment, me } = useFlat()
  // A notification can open a tab directly, e.g. /?tab=house
  const scroller = useRef<HTMLDivElement>(null)
  const [tab, setTab] = useState(() => {
    const params = new URLSearchParams(location.search)
    // Chat notifications sent before chat was a tab open /?chat
    const want = params.has('chat') ? 'chat' : params.get('tab')
    const i = tabs.findIndex((t) => t.label.toLowerCase() === want)
    if (want) history.replaceState(null, '', location.pathname)
    return Math.max(0, i)
  })
  if (!ready) return <FullPageLoading />
  if (onAdminPage())
    return <Suspense fallback={<FullPageLoading />}>{!user ? <SignedOut /> : <AdminScreen />}</Suspense>
  if (!user || !apartment)
    return <Suspense fallback={<FullPageLoading />}>{!user ? <SignedOut /> : <NoApartment />}</Suspense>
  if (!me) return <FullPageLoading />
  return (
    <ChatProvider open={tab === CHAT}>
      <FlatShell tab={tab} setTab={setTab} scroller={scroller} />
    </ChatProvider>
  )
}

function FlatShell({ tab, setTab, scroller }: { tab: number; setTab: (i: number) => void; scroller: React.RefObject<HTMLDivElement | null> }) {
  const chat = useChat()
  usePrefetchTabs()
  const Screen = tabs[tab].screen
  const fallback = (
    <div className="grid min-h-[60svh] place-items-center" aria-label="Loading">
      <MessageLoading />
    </div>
  )
  return (
    <div className="relative flex h-svh flex-col overflow-hidden bg-muted/30 supports-[height:100dvh]:h-dvh">
      {tab === CHAT ? (
        // The chat fills the space above the tab bar and scrolls inside itself
        <div className="min-h-0 flex-1 pb-[calc(5.5rem+max(1rem,env(safe-area-inset-bottom)))]">
          <Suspense fallback={fallback}>
            <Screen goTo={setTab} />
          </Suspense>
        </div>
      ) : (
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
          <main className="mx-auto w-full max-w-xl px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[calc(9rem+env(safe-area-inset-bottom))]">
            <Suspense fallback={fallback}>
              <Screen goTo={setTab} />
            </Suspense>
          </main>
        </div>
      )}
      <RemindersPopup />
      <RotaToaster />
      <div className="pointer-events-none absolute inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 flex justify-center px-4">
        <BottomNavBar
          className="pointer-events-auto"
          items={navItems(chat.unread)}
          value={tab}
          onChange={(i) => {
            setTab(i)
            scroller.current?.scrollTo({ top: 0 })
          }}
          ariaLabel="Rota sections"
        />
      </div>
    </div>
  )
}

export default function App() {
  return (
    <FlatProvider>
      <InstallProvider>
        <Shell />
      </InstallProvider>
    </FlatProvider>
  )
}
