// The flat name at the top right opens everything about the flat and you: people, invite,
// flat info, settings and account. This replaced the House tab.
import { useEffect, useRef, useState } from 'react'
import {
  Bell,
  ChevronDown,
  DoorOpen,
  Download,
  ImagePlus,
  KeyRound,
  LogOut,
  Map as MapIcon,
  NotebookText,
  Share2,
  ShieldCheck,
  SunMoon,
  Trash2,
  UserPlus,
  UserRound,
  UserX,
  Users,
  Volume2,
} from 'lucide-react'
import { Logo } from '@/components/app/brand'
import { FlatInfoBoard } from '@/components/app/flat-info'
import { useInstall } from '@/components/app/install-prompt'
import { NotificationSettings } from '@/components/app/reminders'
import {
  Appearance,
  DeleteConfirm,
  FlatPhotoSettings,
  HandOverFlat,
  InviteFlatmates,
  JoinRequests,
  LeaveFlat,
  Profile,
  SoundsAndVibration,
  WhosHome,
} from '@/components/app/house-settings'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import PreferencesCard, { type PreferenceGroup } from '@/components/ui/preferences-card'
import { useFeedbackPrefs } from '@/lib/feedback'
import { closeFlatMenu, openFlatMenu, setFlatMenuPanel, useFlatMenu } from '@/lib/flat-menu'
import { useFlatPhoto } from '@/lib/photo'
import { useFlat } from '@/lib/store'
import { supabase } from '@/lib/supabase'
import { useTheme } from '@/lib/theme'
import { replayTour } from '@/lib/tour'
import { cn } from '@/lib/utils'

/** The flat's photo in a circle, or the Rota icon when there is none */
function FlatAvatar({ className }: { className?: string }) {
  const { apartment } = useFlat()
  const url = useFlatPhoto(apartment?.photo)
  return (
    <Avatar className={cn('size-8 bg-muted', className)}>
      {url && <AvatarImage src={url} alt="" className="object-cover" />}
      <AvatarFallback className="bg-transparent">
        <Logo shape="round" className="size-full" />
      </AvatarFallback>
    </Avatar>
  )
}

/** Top-right pill (21st "One Button", with avatar): flat photo, flat name and a chevron */
export function FlatMenuButton() {
  const { apartment, isAdmin, requests } = useFlat()
  const waiting = isAdmin ? requests.length : 0
  return (
    <Button
      variant="outline"
      className="relative h-11 max-w-[11.5rem] max-[370px]:max-w-[8.25rem] shrink-0 gap-1.5 rounded-full bg-background py-1 pr-2.5 pl-1 shadow-[0_2px_8px_-4px_rgba(40,24,60,.25)] [-webkit-tap-highlight-color:transparent]"
      onClick={() => openFlatMenu(waiting ? 'requests' : null)}
      aria-haspopup="dialog"
      aria-label={`${apartment?.name ?? 'Flat'} menu${waiting ? `, ${waiting} join request${waiting > 1 ? 's' : ''}` : ''}`}
    >
      <FlatAvatar className="size-9" />
      <span className="min-w-0 truncate text-sm font-semibold">{apartment?.name}</span>
      <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      {waiting > 0 && (
        <span className="absolute -top-0.5 right-0 size-3 rounded-full bg-[#f472b6] ring-2 ring-background" aria-hidden />
      )}
    </Button>
  )
}

/** Only the Rota admin sees the link to /admin (the database answers, so nothing here grants access) */
function usePlatformAdmin(userId?: string) {
  const [yes, setYes] = useState(false)
  useEffect(() => {
    if (!userId) return
    let live = true
    supabase.rpc('is_platform_admin').then(({ data, error }) => live && setYes(!error && data === true))
    return () => {
      live = false
    }
  }, [userId])
  return yes
}

const THEME_LABEL = { light: 'Light', dark: 'Dark', system: 'Same as your phone' } as const

/** The sheet behind the flat name, drawn once by the app shell */
export function FlatMenu() {
  const { open, panel } = useFlatMenu()
  const { apartment, user, state, isAdmin, requests, logout } = useFlat()
  const install = useInstall()
  const [theme] = useTheme()
  const feedback = useFeedbackPrefs()
  const platformAdmin = usePlatformAdmin(user?.id)
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 })
  }, [panel])
  if (!apartment || !user) return null

  const isCreator = apartment.admin_id === user.id
  const people = state.members.length
  const away = state.members.filter((m) => m.away).length
  const home = state.members.filter((m) => m.presence === 'home').length
  const back = () => setFlatMenuPanel(null)
  /** Close the sheet first, then do something that opens its own screen */
  const thenClose = (fn: () => void) => () => {
    closeFlatMenu()
    setTimeout(fn, 350)
  }

  const groups: PreferenceGroup[] = [
    {
      label: 'Flat',
      rows: [
        ...(isAdmin
          ? [
              {
                id: 'requests',
                icon: UserPlus,
                title: 'Join requests',
                hint: requests.length ? `${requests.length} waiting for an answer` : 'No one waiting',
                badge: requests.length ? <Badge className="shrink-0">{requests.length}</Badge> : undefined,
                detail: <JoinRequests />,
              },
            ]
          : []),
        { id: 'invite', icon: Share2, title: 'Invite flatmates', hint: `Apartment ID ${apartment.id}`, detail: <InviteFlatmates /> },
        { id: 'info', icon: NotebookText, title: 'Flat info', hint: 'Wi‑Fi, landlord, Hausmeister, house rules', detail: <FlatInfoBoard /> },
        {
          id: 'people',
          icon: Users,
          title: isAdmin ? 'Flatmates and admins' : 'Who’s home',
          hint: `${home} of ${people} home${away ? ` · ${away} on a break` : ''}`,
          detail: <WhosHome />,
        },
        ...(isAdmin ? [{ id: 'photo', icon: ImagePlus, title: 'Flat photo', hint: apartment.photo ? 'Change or remove it' : 'Add a photo of your place', detail: <FlatPhotoSettings /> }] : []),
      ],
    },
    {
      label: 'You',
      rows: [
        { id: 'profile', icon: UserRound, title: 'Profile and PIN', hint: `@${user.username}`, detail: <Profile /> },
        { id: 'notifications', icon: Bell, title: 'Notifications', hint: 'Chores, swaps, chat and money', detail: <NotificationSettings /> },
        { id: 'appearance', icon: SunMoon, title: 'Appearance', hint: THEME_LABEL[theme], detail: <Appearance /> },
        {
          id: 'sounds',
          icon: Volume2,
          title: 'Sounds and vibration',
          hint: `Vibration ${feedback.haptics ? 'on' : 'off'} · Sound ${feedback.sound ? 'on' : 'off'}`,
          detail: <SoundsAndVibration />,
        },
      ],
    },
    {
      label: 'App',
      rows: [
        ...(install.canInstall ? [{ id: 'install', icon: Download, title: 'Add Rota to your home screen', onSelect: thenClose(install.open) }] : []),
        { id: 'tour', icon: MapIcon, title: 'Show the welcome tour', onSelect: thenClose(replayTour) },
        ...(platformAdmin ? [{ id: 'admin', icon: ShieldCheck, title: 'Admin portal', onSelect: () => location.assign('/admin') }] : []),
      ],
    },
    {
      label: 'Account',
      rows: [
        { id: 'logout', icon: LogOut, title: 'Log out', onSelect: logout },
        ...(isCreator && people > 1
          ? [{ id: 'handover', icon: KeyRound, title: 'Hand the flat over', hint: 'Make a flatmate the owner', detail: <HandOverFlat onDone={back} /> }]
          : []),
        {
          id: 'leave',
          icon: DoorOpen,
          title: 'Leave flat',
          hint: isCreator ? 'Hand it over first' : 'Your account stays',
          tone: 'danger' as const,
          detail: <LeaveFlat onDone={closeFlatMenu} goTo={(p) => setFlatMenuPanel(p || null)} />,
        },
        ...(isCreator
          ? [{ id: 'delete-apartment', icon: Trash2, title: 'Delete apartment', tone: 'danger' as const, detail: <DeleteConfirm what="apartment" onCancel={back} /> }]
          : []),
        { id: 'delete-account', icon: UserX, title: 'Delete account', tone: 'danger' as const, detail: <DeleteConfirm what="account" onCancel={back} /> },
      ],
    },
  ]

  const header = (
    <div className="flex items-center gap-4 px-1 pt-1">
      <button
        type="button"
        disabled={!isAdmin}
        onClick={() => setFlatMenuPanel('photo')}
        aria-label={isAdmin ? 'Change flat photo' : undefined}
        className="shrink-0 rounded-full ring-4 ring-[#ede7f8] dark:ring-white/10"
      >
        <FlatAvatar className="size-16" />
      </button>
      <div className="min-w-0">
        <p className="truncate text-xl font-semibold tracking-tight">{apartment.name}</p>
        <p className="text-sm text-muted-foreground">
          {people} flatmate{people === 1 ? '' : 's'} · ID <span className="font-mono">{apartment.id}</span>
        </p>
      </div>
    </div>
  )

  return (
    <Drawer open={open} onOpenChange={(o) => !o && closeFlatMenu()}>
      <DrawerContent className="h-[92svh]">
        <DrawerTitle className="sr-only">{apartment.name}</DrawerTitle>
        <DrawerDescription className="sr-only">Your flat, its people and your settings</DrawerDescription>
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="mx-auto w-full max-w-md px-4 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
            <PreferencesCard groups={groups} active={panel} onActiveChange={setFlatMenuPanel} header={header} />
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
