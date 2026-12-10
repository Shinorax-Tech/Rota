import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { AvatarPresence } from '@/components/ui/status-picker'
import { cn } from '@/lib/utils'
import type { Presence } from '@/lib/types'

type Who = { name: string; color: string; avatarUrl?: string | null; presence?: Presence | null }

/** A flatmate's photo or initial. showPresence adds the Home / Out badge on the corner. */
export function MemberAvatar({ member, className, showPresence }: { member?: Who; className?: string; showPresence?: boolean }) {
  const avatar = (
    <Avatar className={cn('size-9', showPresence ? 'size-full' : className)}>
      {member?.avatarUrl && <AvatarImage src={member.avatarUrl} alt="" className="object-cover" />}
      <AvatarFallback className="font-semibold text-white" style={{ background: member?.color ?? '#a3a3a3' }}>
        {member?.name.slice(0, 1).toUpperCase() ?? '?'}
      </AvatarFallback>
    </Avatar>
  )
  if (!showPresence) return avatar
  return (
    <span className={cn('relative inline-flex size-9 shrink-0', className)}>
      {avatar}
      <AvatarPresence status={member?.presence} />
    </span>
  )
}
