import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'

type Who = { name: string; color: string; avatarUrl?: string | null }

export function MemberAvatar({ member, className }: { member?: Who; className?: string }) {
  return (
    <Avatar className={cn('size-9', className)}>
      {member?.avatarUrl && <AvatarImage src={member.avatarUrl} alt="" className="object-cover" />}
      <AvatarFallback className="font-semibold text-white" style={{ background: member?.color ?? '#a3a3a3' }}>
        {member?.name.slice(0, 1).toUpperCase() ?? '?'}
      </AvatarFallback>
    </Avatar>
  )
}
