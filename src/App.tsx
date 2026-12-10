import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { CalendarDays, ListChecks, MessagesSquare, Repeat, Users, type LucideIcon } from 'lucide-react'
import { BottomNavBar } from '@/components/ui/bottom-nav-bar'
import { InstallProvider } from '@/components/app/install-prompt'
import { RemindersPopup } from '@/components/app/reminders'
import { RotaToaster } from '@/components/ui/toast1'
import { FlatProvider, useFlat } from '@/lib/store'
import { FullPageLoading } from '@/components/app/full-page-loading'
import { MessageLoading } from '@/components/ui/message-loading'
import { Badge } from '@/components/ui/badge'
import { ChatProvider, useChat } from '@/lib/chat'
import { setTourShowing } from '@/lib/tour'
import { ErrorBoundary } from '@/components/app/error-boundary'
import { FlatMenu } from '@/components/app/flat-menu'
import { openFlatMenu } from '@/lib/flat-menu'
import { setErrorContext } from '@/lib/errors'
import { useAutoPresence } from '@/lib/presence'

// Each tab (and the sign-up screens) is its own download, fetched the first time it's
// opened, so the app shell appears quickly
const load = {
  week: () => import('@/screens/week'),
  calendar: () => import('@/screens/calendar'),
  chores: () => import('@/screens/chores'),
  together: () => import('@/screens/together'),
  chat: () => import('@/screens/chat'),
}
const WeekScreen = lazy(() => load.week().then((m) => ({ default: m.WeekScreen })))
const CalendarScreen = lazy(() => load.calendar().then((m) => ({ default: m.CalendarScreen })))
const ChoresScreen = lazy(() => load.chores().then((m) => ({ default: m.ChoresScreen })))
const TogetherScreen = lazy(() => load.together().then((m) => ({ default: m.TogetherScreen })))
const SignedOut = lazy(() => import('@/screens/onboarding').then((m) => ({ default: m.SignedOut })))
const NoApartment = lazy(() => import('@/screens/onboarding').then((m) => ({ default: m.NoApartment })))
const ChatScreen = lazy(() => load.chat().then((m) => ({ default: m.ChatScreen })))
const WelcomeTour = lazy(() => import('@/components/app/welcome-tour').then((m) => ({ default: m.WelcomeTour })))
const AdminScreen = lazy(() => import('@/screens/admin').then((m) => ({ default: m.AdminScreen })))

/** rota-task.netlify.app/admin opens the admin portal (the database decides who may use it) */
const onAdminPage = () => location.pathname.replace(/\/+$/, '') === '/admin'

type Tab = { label: string; icon: LucideIcon; accent: string; screen: React.ComponentType<{ goTo: (i: number) => void }> }

// Active pill colours alternate the logo's amber and lavender. Everything about the flat
// and your settings (the old House tab) sits behind the flat name at the top right.
const tabs: Tab[] = [
  { label: 'Week', icon: ListChecks, accent: '#ffc94d', screen: WeekScreen },
  { label: 'Calendar', icon: CalendarDays, accent: '#b79cff', screen: CalendarScreen },
  { label: 'Chores', icon: Repeat, accent: '#ffc94d', screen: ChoresScreen },
  { label: 'Chat', icon: MessagesSquare, accent: '#b79cff', screen: ChatScreen },
  { label: 'Together', icon: Users, accent: '#ffc94d', screen: TogetherScreen },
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
  // A notification can open a tab directly, e.g. /?tab=together
  const scroller = useRef<HTMLDivElement>(null)
  const [tab, setTab] = useState(() => {
    const params = new URLSearchParams(location.search)
    // Chat notifications sent before chat was a tab open /?chat
    const want = params.has('chat') ? 'chat' : params.get('tab')
    const i = tabs.findIndex((t) => t.label.toLowerCase() === want)
    if (want) history.replaceState(null, '', location.pathname)
    // House is now the flat menu: join request notifications open it on the requests
    if (want === 'house') openFlatMenu('requests')
    return Math.max(0, i)
  })
  // Errors say which flat and tab they happened in
  useEffect(() => {
    setErrorContext({ flat: apartment?.id, tab: onAdminPage() ? 'Admin' : !user ? 'Signed out' : !apartment ? 'No flat' : tabs[tab].label })
  }, [apartment?.id, user, apartment, tab])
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

const tourKey = (userId: string) => `rota:tour-seen:${userId}`

/** The welcome tour opens once for each account on a phone, and again from the flat menu */
function useWelcomeTour(userId: string) {
  const [open, setOpen] = useState(() => !localStorage.getItem(tourKey(userId)))
  useEffect(() => {
    setTourShowing(open)
  }, [open])
  useEffect(() => {
    const replay = () => setOpen(true)
    window.addEventListener('rota:replay-tour', replay)
    return () => window.removeEventListener('rota:replay-tour', replay)
  }, [])
  const done = () => {
    localStorage.setItem(tourKey(userId), String(Date.now()))
    setOpen(false)
  }
  return { open, done }
}

function FlatShell({ tab, setTab, scroller }: { tab: number; setTab: (i: number) => void; scroller: React.RefObject<HTMLDivElement | null> }) {
  const chat = useChat()
  const { me } = useFlat()
  const tour = useWelcomeTour(me!.id)
  // Home / Out from location, for people who switched it on (only ever sends the status)
  useAutoPresence()
  // Once the app has settled, fetch the other tabs in the background. The service worker keeps
  // them, so every tab still opens offline (not only the ones visited while online).
  useEffect(() => {
    const t = setTimeout(() => {
      if (navigator.onLine) for (const get of Object.values(load)) void get().catch(() => {})
    }, 4000)
    return () => clearTimeout(t)
  }, [])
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
          <ErrorBoundary resetKey={tab}>
            <Suspense fallback={fallback}>
              <Screen goTo={setTab} />
            </Suspense>
          </ErrorBoundary>
        </div>
      ) : (
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
          <main className="mx-auto w-full max-w-xl px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[calc(9rem+env(safe-area-inset-bottom))]">
            <ErrorBoundary resetKey={tab}>
              <Suspense fallback={fallback}>
                <Screen goTo={setTab} />
              </Suspense>
            </ErrorBoundary>
          </main>
        </div>
      )}
      {tour.open && (
        <Suspense fallback={null}>
          <WelcomeTour open onDone={tour.done} />
        </Suspense>
      )}
      <FlatMenu />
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
    <ErrorBoundary>
      <FlatProvider>
        <InstallProvider>
          <Shell />
        </InstallProvider>
      </FlatProvider>
    </ErrorBoundary>
  )
}
