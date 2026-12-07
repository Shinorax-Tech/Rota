import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useActions } from '@/lib/actions'
import { dayKey } from '@/lib/rotation'
import { useFlat } from '@/lib/store'

/** Bottom sheet for a one-off custom task */
export function AddTaskDrawer({ defaultDate }: { defaultDate?: Date }) {
  const { state, me } = useFlat()
  const { addTask } = useActions()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(dayKey(defaultDate ?? new Date()))
  const [assignee, setAssignee] = useState(me?.id ?? '')

  const save = async () => {
    if (!title.trim() || !assignee) return
    await addTask({ title, date: new Date(date + 'T12:00:00'), assignee })
    setTitle('')
    setOpen(false)
  }

  return (
    <Drawer
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) setDate(dayKey(defaultDate ?? new Date()))
      }}
    >
      <DrawerTrigger asChild>
        <Button size="icon" aria-label="Add task" className="fixed right-4 bottom-[calc(max(1rem,env(safe-area-inset-bottom))+6.75rem)] z-20 size-14 rounded-full bg-[#ffc94d] text-[#1c1626] shadow-[0_10px_24px_-8px_rgb(242_140_15/0.6)] hover:bg-[#ffbe2e] md:right-[calc(50%-20rem)]">
          <Plus className="size-6" />
        </Button>
      </DrawerTrigger>
      <DrawerContent>
        <div className="mx-auto w-full max-w-md">
          <DrawerHeader>
            <DrawerTitle>New task</DrawerTitle>
            <DrawerDescription>A one-off job, like "buy toilet paper" or "defrost the freezer".</DrawerDescription>
          </DrawerHeader>
          <form
            className="flex flex-col gap-4 px-4"
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor="task-title">What needs doing?</Label>
              <Input id="task-title" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Buy toilet paper" autoFocus className="h-12 text-base" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="task-date">When</Label>
                <Input id="task-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-12 text-base" />
              </div>
              <div className="flex flex-col gap-2">
                <Label>Who</Label>
                <Select value={assignee} onValueChange={setAssignee}>
                  <SelectTrigger className="h-12 text-base">
                    <SelectValue placeholder="Pick someone" />
                  </SelectTrigger>
                  <SelectContent>
                    {state.members.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <button type="submit" hidden />
          </form>
          <DrawerFooter>
            <Button size="lg" onClick={() => void save()} disabled={!title.trim()}>
              Add task
            </Button>
          </DrawerFooter>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
