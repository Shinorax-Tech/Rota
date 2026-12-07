import { useState } from 'react'
import { CalendarDays, Home, ListChecks, Repeat, Users, type LucideIcon } from 'lucide-react'
import MeniscusTabBar from '@/components/meniscus-liquid-tab-bar'
import { InstallProvider } from '@/components/app/install-prompt'
import { RemindersPopup } from '@/components/app/reminders'
import { FlatProvider, useFlat } from '@/lib/store'
import { CalendarScreen } from '@/screens/calendar'
import { ChoresScreen } from '@/screens/chores'
import { HouseScreen } from '@/screens/house'
import { FullPageLoading, NoApartment, SignedOut } from '@/screens/onboarding'
import { TogetherScreen } from '@/screens/together'
import { WeekScreen } from '@/screens/week'

type Tab = { label: string; icon: LucideIcon; accent: string; screen: (p: { goTo: (i: number) => void }) => React.JSX.Element }

// Bead colours alternate the logo's amber and lavender
const tabs: Tab[] = [
  { label: 'This week', icon: ListChecks, accent: '#ffc94d', screen: WeekScreen },
  { label: 'Calendar', icon: CalendarDays, accent: '#b79cff', screen: CalendarScreen },
  { label: 'Chores', icon: Repeat, accent: '#ffc94d', screen: ChoresScreen },
  { label: 'Together', icon: Users, accent: '#b79cff', screen: TogetherScreen },
  { label: 'House', icon: Home, accent: '#ffc94d', screen: HouseScreen },
]

const navItems = tabs.map(({ label, icon: Icon, accent }) => ({
  label,
  accent,
  iconIsElement: true,
  icon: <Icon strokeWidth={1.8} />,
}))

function Shell() {
  const { ready, user, apartment, me } = useFlat()
  // A notification can open a tab directly, e.g. /?tab=house
  const [tab, setTab] = useState(() => {
    const want = new URLSearchParams(location.search).get('tab')
    const i = tabs.findIndex((t) => t.label.toLowerCase() === want)
    if (want) history.replaceState(null, '', location.pathname)
    return Math.max(0, i)
  })
  if (!ready) return <FullPageLoading />
  if (!user) return <SignedOut />
  if (!apartment) return <NoApartment />
  if (!me) return <FullPageLoading />
  const Screen = tabs[tab].screen
  return (
    <div className="min-h-svh bg-muted/30">
      <main className="mx-auto w-full max-w-xl px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[calc(9rem+env(safe-area-inset-bottom))]">
        <Screen goTo={setTab} />
      </main>
      <RemindersPopup />
      <div className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 flex justify-center px-4">
        <MeniscusTabBar
          className="pointer-events-auto"
          items={navItems}
          value={tab}
          onChange={setTab}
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
