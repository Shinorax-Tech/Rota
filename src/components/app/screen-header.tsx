import { MemberAvatar } from '@/components/app/member-avatar'
import { Logo } from '@/components/app/brand'
import { useFlat } from '@/lib/store'

/** Top row on every tab: your avatar, a greeting and the app icon */
export function ScreenHeader() {
  const { me, apartment } = useFlat()
  return (
    <div className="flex items-center gap-3">
      <MemberAvatar member={me} className="size-11 ring-2 ring-border" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="text-xs text-muted-foreground">Welcome back</p>
        <p className="truncate font-semibold">{me?.name}</p>
      </div>
      <div className="flex items-center gap-2 rounded-full bg-background py-1 pr-1 pl-3 ring-1 ring-border">
        <span className="max-w-28 truncate text-xs text-muted-foreground">{apartment?.name}</span>
        <Logo shape="round" className="size-8" />
      </div>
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
