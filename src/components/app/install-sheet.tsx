import type { ReactNode } from 'react'
import { Download, EllipsisVertical, Plus, Share, Smartphone } from 'lucide-react'
import { Logo, Wordmark } from '@/components/app/brand'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'

/** "Add Rota to your home screen" sheet, loaded only when it opens */
export function InstallSheet({
  open: show,
  ios,
  canOneTap,
  onOpen,
  onClose: close,
  onInstall,
}: {
  open: boolean
  ios: boolean
  canOneTap: boolean
  onOpen: () => void
  onClose: () => void
  onInstall: () => void
}) {
  return (
    <Drawer open={show} onOpenChange={(o) => (o ? onOpen() : close())}>
      <DrawerContent>
        <div className="mx-auto w-full max-w-md">
          <DrawerHeader className="justify-items-center text-center">
            <Logo className="size-16 drop-shadow-lg" />
            <DrawerTitle className="mt-3 flex items-center justify-center gap-2 text-xl">
              <span className="font-light">Add</span> <Wordmark className="h-8" /> <span className="font-light">to your home screen</span>
            </DrawerTitle>
            <DrawerDescription>It opens full screen like an app, right from your phone’s home screen.</DrawerDescription>
          </DrawerHeader>

          {ios ? (
            <ol className="flex flex-col gap-3 px-4">
              <Step n={1} icon={<Share className="size-5" />}>
                Tap the <b>Share</b> button in Safari’s toolbar
              </Step>
              <Step n={2} icon={<Plus className="size-5" />}>
                Scroll down and tap <b>Add to Home Screen</b>
              </Step>
              <Step n={3} icon={<span className="text-sm font-semibold">Add</span>}>
                Tap <b>Add</b> in the top corner
              </Step>
            </ol>
          ) : !canOneTap ? (
            // Android without the one-tap install (e.g. a private tab): the manual way
            <ol className="flex flex-col gap-3 px-4">
              <Step n={1} icon={<EllipsisVertical className="size-5" />}>
                Tap the <b>⋮</b> menu in the top corner of Chrome
              </Step>
              <Step n={2} icon={<Smartphone className="size-5" />}>
                Tap <b>Add to Home screen</b> or <b>Install app</b>
              </Step>
              <Step n={3} icon={<span className="text-sm font-semibold">Add</span>}>
                Tap <b>Install</b> to confirm
              </Step>
            </ol>
          ) : null}

          <DrawerFooter>
            {!ios && canOneTap && (
              <Button size="lg" className="h-12" onClick={() => onInstall()}>
                <Download className="mr-2 size-4" /> Install Rota
              </Button>
            )}
            <Button variant={ios || !canOneTap ? 'default' : 'ghost'} size="lg" className="h-12" onClick={close}>
              {ios || !canOneTap ? 'Got it' : 'Not now'}
            </Button>
          </DrawerFooter>
        </div>
      </DrawerContent>
    </Drawer>  )
}

function Step({ n, icon, children }: { n: number; icon: ReactNode; children: ReactNode }) {
  const blob = ['blob-sun', 'blob-lavender', 'blob-pink'][n - 1]
  return (
    <li className="flex items-center gap-3 rounded-2xl border bg-background p-3">
      <span className={`blob ${blob} grid size-11 shrink-0 place-items-center rounded-xl`}>{icon}</span>
      <span className="text-sm">
        <span className="mr-1 text-muted-foreground">{n}.</span>
        {children}
      </span>
    </li>
  )
}
