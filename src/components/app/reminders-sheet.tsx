import { useState } from 'react'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import { VerifyIdentity3 } from '@/components/ui/verify-identity-3'

/** The "turn on notifications" sheet (21st Push Approval Card), loaded only when it opens */
export function RemindersSheet({
  open,
  onOpen,
  onClose,
  turnOn,
}: {
  open: boolean
  onOpen: () => void
  onClose: () => void
  turnOn: () => Promise<string | undefined>
}) {
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const close = onClose
  return (
    <Drawer open={open} onOpenChange={(o) => (o ? onOpen() : close())}>
      <DrawerContent className="border-0 bg-transparent">
        <div className="mx-auto w-full max-w-md px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <DrawerTitle className="sr-only">Turn on notifications</DrawerTitle>
          <DrawerDescription className="sr-only">Get a nudge when a chore is yours and when the flat needs you.</DrawerDescription>
          <VerifyIdentity3
            title={done ? 'You’re all set' : 'Turn on notifications'}
            text="A nudge on the morning your chore is due, plus swaps, reactions, shopping and money. Pick what you want later in House."
            status={done ? 'Notifications are on for this phone' : asking ? 'Waiting for you to tap Allow…' : (error ?? 'Notifications are off')}
            waiting={asking}
            done={done}
            actionLabel="Turn on notifications"
            actionDisabled={asking}
            onAction={async () => {
              setAsking(true)
              setError(null)
              const problem = await turnOn()
              setAsking(false)
              if (problem) return setError(problem)
              setDone(true)
              setTimeout(close, 1400)
            }}
            dismissLabel="Not now"
            onDismiss={done ? undefined : close}
          />
        </div>
      </DrawerContent>
    </Drawer>
  )
}
