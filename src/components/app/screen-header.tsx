import { MemberAvatar } from '@/components/app/member-avatar'
import { FlatMenuButton } from '@/components/app/flat-menu'
import { useFlat } from '@/lib/store'

/** Top row on every tab: your avatar, a greeting and the flat name, which opens the flat menu */
export function ScreenHeader() {
  const { me } = useFlat()
  return (
    <div className="flex items-center gap-3">
      <MemberAvatar member={me} className="size-11 ring-2 ring-border" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-xs text-muted-foreground">Welcome back</p>
        <p className="truncate font-semibold">{me?.name}</p>
      </div>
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
