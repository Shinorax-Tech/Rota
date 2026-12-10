import { useMemo, useRef, useState } from 'react'
import { format, isSameDay, isToday, isYesterday } from 'date-fns'
import { ArrowLeft, ArrowUpIcon } from 'lucide-react'
import {
  Chat,
  ChatInputArea,
  ChatInputField,
  ChatInputSubmit,
  ChatMessageAvatar,
  ChatMessageBubble,
  ChatMessageRow,
  ChatMessages,
  ChatMessageTime,
  ChatViewport,
  type ChatSubmitEvent,
} from '@/components/ui/chat'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { MessageLoading } from '@/components/ui/message-loading'
import { MemberAvatar } from '@/components/app/member-avatar'
import { useChat, type ChatMessage } from '@/lib/chat'
import { useFlat } from '@/lib/store'
import type { Member } from '@/lib/types'

const dayLabel = (d: Date) => (isToday(d) ? 'Today' : isYesterday(d) ? 'Yesterday' : format(d, 'EEEE, d MMMM'))
/** A new bubble group starts after another person, a new day or a 5-minute gap */
const sameGroup = (a?: ChatMessage, b?: ChatMessage) =>
  !!a && !!b && a.author === b.author && isSameDay(new Date(a.created_at), new Date(b.created_at)) && Date.parse(b.created_at) - Date.parse(a.created_at) < 5 * 60 * 1000

/** The flat's group chat, full screen over the tabs (21st Chat by joyco) */
export function ChatScreen() {
  const { state, user, apartment } = useFlat()
  const { messages, loading, missing, send, remove, setOpen } = useChat()
  const [input, setInput] = useState('')
  const [deleting, setDeleting] = useState<ChatMessage>()
  const press = useRef<number>(undefined)

  const people = useMemo(() => new Map(state.members.map((m) => [m.id, m])), [state.members])
  const who = (id: string | null): Pick<Member, 'name' | 'color' | 'avatarUrl'> =>
    (id && people.get(id)) || { name: 'Former flatmate', color: '#a3a3a3', avatarUrl: null }

  const onSubmit = (e: ChatSubmitEvent) => {
    setInput('')
    void send(e.message)
  }

  // Press and hold (or right-click) your own message to delete it
  const holdStart = (m: ChatMessage) => {
    window.clearTimeout(press.current)
    press.current = window.setTimeout(() => setDeleting(m), 550)
  }
  const holdEnd = () => window.clearTimeout(press.current)

  return (
    <div className="flex h-full flex-col bg-muted/30">
      <header className="mx-auto flex w-full max-w-xl items-center gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <Button variant="ghost" size="icon" aria-label="Back" onClick={() => setOpen(false)}>
          <ArrowLeft className="size-5" />
        </Button>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate font-semibold">{apartment?.name ?? 'Flat'} chat</p>
          <p className="truncate text-xs text-muted-foreground">{state.members.map((m) => m.name).join(', ')}</p>
        </div>
        <div className="flex -space-x-2">
          {state.members.slice(0, 4).map((m) => (
            <MemberAvatar key={m.id} member={m} className="size-8 ring-2 ring-background" />
          ))}
        </div>
      </header>

      <Chat onSubmit={onSubmit}>
        <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <ChatViewport className="min-h-0 flex-1 rounded-3xl">
            <ChatMessages className="w-full py-2">
              {loading ? (
                <div className="grid min-h-[50svh] place-items-center" aria-label="Loading">
                  <MessageLoading />
                </div>
              ) : missing ? (
                <p className="grid min-h-[50svh] place-items-center px-6 text-center text-sm text-muted-foreground">
                  The chat isn’t switched on yet. Ask whoever runs Rota to add it.
                </p>
              ) : !messages.length ? (
                <div className="grid min-h-[50svh] place-items-center px-6 text-center">
                  <div>
                    <p className="text-2xl">👋</p>
                    <p className="mt-2 font-semibold">Say hi to your flatmates</p>
                    <p className="mt-1 text-sm text-muted-foreground">Everyone in {apartment?.name ?? 'the flat'} sees what you write here.</p>
                  </div>
                </div>
              ) : (
                messages.map((m, i) => {
                  const prev = messages[i - 1]
                  const next = messages[i + 1]
                  const at = new Date(m.created_at)
                  const newDay = !prev || !isSameDay(new Date(prev.created_at), at)
                  const first = !sameGroup(prev, m)
                  const last = !sameGroup(m, next)
                  const mine = m.author === user?.id
                  const author = who(m.author)
                  return (
                    <div key={m.id}>
                      {newDay && <p className="my-4 text-center text-xs font-medium text-muted-foreground">{dayLabel(at)}</p>}
                      {!mine && first && <p className="mt-3 -mb-0.5 pl-10 text-xs font-medium text-muted-foreground">{author.name}</p>}
                      <ChatMessageRow variant={mine ? 'self' : 'peer'} className={last ? 'mt-1 mb-3' : 'my-1'}>
                        {mine ? null : last ? (
                          <ChatMessageAvatar
                            src={author.avatarUrl ?? undefined}
                            alt={author.name}
                            fallback={
                              <span className="grid size-full place-items-center rounded-full font-semibold text-white" style={{ background: author.color }}>
                                {author.name.slice(0, 1).toUpperCase()}
                              </span>
                            }
                          />
                        ) : (
                          <span className="size-8 [grid-area:avatar] mr-2" />
                        )}
                        <ChatMessageBubble
                          className={`max-w-[78vw] text-[0.95rem] sm:max-w-96 ${m.pending ? 'opacity-60' : ''} ${mine ? 'select-none' : ''}`}
                          onPointerDown={mine && !m.pending ? () => holdStart(m) : undefined}
                          onPointerUp={holdEnd}
                          onPointerLeave={holdEnd}
                          onPointerCancel={holdEnd}
                          onContextMenu={
                            mine && !m.pending
                              ? (e) => {
                                  e.preventDefault()
                                  holdEnd()
                                  setDeleting(m)
                                }
                              : undefined
                          }
                        >
                          {m.body}
                        </ChatMessageBubble>
                        {last && (
                          <ChatMessageTime dateTime={at} className="mt-1">
                            {m.pending ? 'Sending…' : format(at, 'HH:mm')}
                          </ChatMessageTime>
                        )}
                      </ChatMessageRow>
                    </div>
                  )
                })
              )}
            </ChatMessages>
          </ChatViewport>

          <ChatInputArea className="bg-background">
            <ChatInputField
              multiline
              placeholder={missing ? 'Chat isn’t on yet' : 'Message the flat'}
              aria-label="Message"
              maxLength={2000}
              enterKeyHint="send"
              disabled={missing}
              value={input}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setInput(e.target.value)}
            />
            <ChatInputSubmit disabled={!input.trim() || missing}>
              <ArrowUpIcon className="size-[1.2em]" />
              <span className="sr-only">Send</span>
            </ChatInputSubmit>
          </ChatInputArea>
        </div>
      </Chat>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this message?</AlertDialogTitle>
            <AlertDialogDescription className="line-clamp-3">“{deleting?.body}”</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleting) void remove(deleting.id)
                setDeleting(undefined)
              }}
            >
              Delete for everyone
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
