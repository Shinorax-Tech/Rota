import { Check, MessagesSquare, Repeat, ShoppingBasket, Wallet } from 'lucide-react'
import { MemberAvatar } from '@/components/app/member-avatar'
import { OnboardingDialog, type OnboardingSlide } from '@/components/ui/onboarding-dialog'
import { useFlat } from '@/lib/store'
import type { Member } from '@/lib/types'




const Art = ({ tone, children }: { tone: string; children: React.ReactNode }) => (
  <div className={`blob ${tone} flex aspect-[4/3] flex-col justify-center gap-2 p-5`}>{children}</div>
)

/** A pretend chore row, drawn with the same shapes as the Week tab */
function Row({ title, who, done }: { title: string; who?: Member; done?: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white/75 px-3 py-2.5 shadow-sm">
      <span className={`grid size-6 shrink-0 place-items-center rounded-md border ${done ? 'border-[#1c1626] bg-[#1c1626] text-white' : 'border-[#1c1626]/30 bg-white'}`}>
        {done && <Check className="size-4" strokeWidth={3} />}
      </span>
      <span className={`flex-1 truncate text-sm font-semibold ${done ? 'line-through opacity-50' : ''}`}>{title}</span>
      {who && <MemberAvatar member={who} className="size-6 text-xs" />}
    </div>
  )
}

function slidesFor(members: Member[], me?: Member): OnboardingSlide[] {
  const others = members.filter((m) => m.id !== me?.id)
  const a = others[0] ?? { id: 'a', name: 'Khatri', color: '#e08a00' } as Member
  const b = others[1] ?? { id: 'b', name: 'Deepa', color: '#db2777' } as Member
  const you = me ?? ({ id: 'me', name: 'You', color: '#7c5cff' } as Member)
  const rotation = [you, a, b]
  return [
    {
      id: 'week',
      title: 'Your week at a glance',
      description: 'The Week tab shows the chores that are yours this week and what your flatmates have on. Tap the box when one’s done and everyone sees it.',
      art: (
        <Art tone="blob-lavender">
          <Row title="Bathroom" who={you} done />
          <Row title="Kitchen" who={you} />
          <Row title="Bins" who={a} />
        </Art>
      ),
    },
    {
      id: 'turns',
      title: 'Chores take turns',
      description: 'Each chore moves to the next person every week, so nobody is stuck with the bins. Busy? Ask to swap. Going away? Tap your flat’s name, then Who’s home, and switch yourself off so the rest cover.',
      art: (
        <Art tone="blob-sun">
          <div className="flex items-center justify-center gap-2">
            {rotation.map((m, i) => (
              <div key={m.id} className="flex items-center gap-2">
                <div className="flex flex-col items-center gap-1">
                  <MemberAvatar member={m} className={`size-14 text-lg ring-4 ${i === 0 ? 'ring-white' : 'ring-white/40'}`} />
                  <span className="text-xs font-semibold">{i === 0 ? 'This week' : i === 1 ? 'Next week' : 'Then'}</span>
                </div>
                {i < rotation.length - 1 && <Repeat className="mb-5 size-4 opacity-60" aria-hidden />}
              </div>
            ))}
          </div>
          <div className="mx-auto mt-2 rounded-full bg-white/70 px-3 py-1 text-xs font-semibold">Bathroom · every Saturday</div>
        </Art>
      ),
    },
    {
      id: 'together',
      title: 'Run the flat together',
      description: 'Chat with the flat, keep one shopping list, split what you pay for, and see every chore on the Calendar. Turn on notifications and Rota nudges you on the day.',
      art: (
        <Art tone="blob-mint">
          <div className="max-w-[80%] self-start rounded-2xl rounded-bl-md bg-white/80 px-3 py-2 text-sm shadow-sm">
            <span className="font-semibold">{a.name}:</span> We’re out of milk 🥛
          </div>
          <div className="flex gap-2">
            {[
              { icon: MessagesSquare, label: 'Chat' },
              { icon: ShoppingBasket, label: 'Shopping' },
              { icon: Wallet, label: 'Money' },
            ].map(({ icon: Icon, label }) => (
              <div key={label} className="flex flex-1 flex-col items-center gap-1 rounded-2xl bg-white/75 py-3 text-xs font-semibold shadow-sm">
                <Icon className="size-5" aria-hidden />
                {label}
              </div>
            ))}
          </div>
        </Art>
      ),
    },
  ]
}

/** Three-screen intro for someone new to the flat (21st Onboarding Dialog) */
export function WelcomeTour({ open, onDone }: { open: boolean; onDone: () => void }) {
  const { state, me } = useFlat()
  return <OnboardingDialog open={open} onDone={onDone} slides={slidesFor(state.members, me)} doneLabel="Let’s go" />
}
