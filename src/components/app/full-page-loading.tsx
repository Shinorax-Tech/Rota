import { MessageLoading } from '@/components/ui/message-loading'

export function FullPageLoading({ label }: { label?: string }) {
  return (
    <div className="grid min-h-svh place-items-center" aria-label={label ?? 'Loading'}>
      <div className="flex flex-col items-center gap-3 text-sm text-muted-foreground">
        <MessageLoading />
        {label}
      </div>
    </div>
  )
}
