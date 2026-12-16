import { MapPin } from 'lucide-react'
import { MemberAvatar } from '@/components/app/member-avatar'
import { FlatMenuButton } from '@/components/app/flat-menu'
import { StatusPicker, type StatusOption } from '@/components/ui/status-picker'
import { errorToast } from '@/components/ui/toast1'
import { openFlatMenu } from '@/lib/flat-menu'
import { presenceText, useLocationPrefs } from '@/lib/presence'
import { useFlat } from '@/lib/store'

const STATUS_OPTIONS: StatusOption[] = [
  { id: 'home', label: 'Home', hint: 'I’m in the flat' },
  { id: 'out', label: 'Out', hint: 'Not at home right now' },
]

/** Top row on every tab: your avatar and Home / Out status (tap to change), and the flat name, which opens the flat menu */
export function ScreenHeader() {
  const { me, setPresence } = useFlat()
  const location = useLocationPrefs()
  if (!me) return null
  return (
    <div className="flex items-center gap-3">
      <StatusPicker
        className="flex-1"
        avatar={<MemberAvatar member={me} className="size-11 ring-2 ring-border" />}
        caption="Welcome back"
        name={me.name}
        status={me.presence}
        statusLabel={presenceText(me)}
        options={STATUS_OPTIONS}
        onStatusChange={(s) =>
          void setPresence(s).then((err) => {
            if (err) errorToast('Your status didn’t change', err)
          })
        }
        footer={
          <button type="button" className="flex w-full items-center gap-1.5 text-left underline-offset-2 hover:underline" onClick={() => openFlatMenu('people')}>
            <MapPin className="size-3.5 shrink-0" />
            {location.on && location.home ? 'Updates from your location when you open Rota' : 'Set it from your location'}
          </button>
        }
      />
      <FlatMenuButton />
    </div>
  )
}

/** Big two-weight headline: thin first line, bold second line */
export function Headline({ light, bold }: { light: string; bold: string }) {
  return (
    <h1 className="text-[2.1rem] leading-[1.1] tracking-tight">
      <span className="font-extralight">{light}</span>
      <br />
      <span className="font-semibold">{bold}</span>
    </h1>
  )
}
