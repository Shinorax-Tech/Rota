import { lazy, Suspense, useRef, useState } from 'react'
import { CalendarDays, Home, ListChecks, MessagesSquare, Repeat, Users, type LucideIcon } from 'lucide-react'
import MeniscusTabBar from '@/components/meniscus-liquid-tab-bar'
import { InstallProvider } from '@/components/app/install-prompt'
import { RemindersPopup } from '@/components/app/reminders'
import { RotaToaster } from '@/components/ui/toast1'
import { FlatProvider, useFlat } from '@/lib/store'
import { FullPageLoading } from '@/components/app/full-page-loading'
import { MessageLoading } from '@/components/ui/message-loading'
import { Badge } from '@/components/ui/badge'
import { ChatProvider, useChat } from '@/lib/chat'

// Each tab (and the sign-up screens) is its own download, fetched the first time it's
// opened, so the app shell appears quickly
const WeekScreen = lazy(() => import('@/screens/week').then((m) => ({ default: m.WeekScreen })))
const CalendarScreen = lazy(() => import('@/screens/calendar').then((m) => ({ default: m.CalendarScreen })))
const ChoresScreen = lazy(() => import('@/screens/chores').then((m) => ({ default: m.ChoresScreen })))
const TogetherScreen = lazy(() => import('@/screens/together').then((m) => ({ default: m.TogetherScreen })))
const HouseScreen = lazy(() => import('@/screens/house').then((m) => ({ default: m.HouseScreen })))
const SignedOut = lazy(() => import('@/screens/onboarding').then((m) => ({ default: m.SignedOut })))
const NoApartment = lazy(() => import('@/screens/onboarding').then((m) => ({ default: m.NoApartment })))
const ChatScreen = lazy(() => import('@/screens/chat').then((m) => ({ default: m.ChatScreen })))
const AdminScreen = lazy(() => import('@/screens/admin').then((m) => ({ default: m.AdminScreen })))

/** rota-task.netlify.app/admin opens the admin portal (the database decides who may use it) */
const onAdminPage = () => location.pathname.replace(/\/+$/, '') === '/admin'

type Tab = { label: string; icon: LucideIcon; accent: string; screen: React.ComponentType<{ goTo: (i: number) => void }> }

// Bead colours alternate the logo's amber and lavender
const tabs: Tab[] = [
  { label: 'This week', icon: ListChecks, accent: '#ffc94d', screen: WeekScreen },
  { label: 'Calendar', icon: CalendarDays, accent: '#b79cff', screen: CalendarScreen },
  { label: 'Chores', icon: Repeat, accent: '#ffc94d', screen: ChoresScreen },
  { label: 'Chat', icon: MessagesSquare, accent: '#b79cff', screen: ChatScreen },
  { label: 'Together', icon: Users, accent: '#ffc94d', screen: TogetherScreen },
  { label: 'House', icon: Home, accent: '#b79cff', screen: HouseScreen },
]
const CHAT = tabs.findIndex((t) => t.label === 'Chat')

/** The tab bar's items; the Chat icon carries the number of new messages */
const navItems = (unread: number) =>
  tabs.map(({ label, icon: Icon, accent }, i) => ({
    label,
    accent,
    iconIsElement: true,
    icon:
      i === CHAT && unread > 0 ? (
        <span className="relative">
          <Icon strokeWidth={1.8} />
          <Badge className="absolute -top-2 -right-2.5 h-[18px] min-w-[18px] justify-center px-1 text-[0.6rem] leading-none ring-2 ring-white">
            {unread > 99 ? '99+' : unread}
          </Badge>
          <span className="sr-only">, {unread} new</span>
        </span>
      ) : (
        <Icon strokeWidth={1.8} />
      ),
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
        <MeniscusTabBar
          className="pointer-events-auto"
          items={navItems(chat.unread)}
          value={tab}
          onChange={(i) => {
            setTab(i)
            scroller.current?.scrollTo({ top: 0 })
          }}
          theme="light"
          height={70}
          radius={30}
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
