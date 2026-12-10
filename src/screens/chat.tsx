import { useMemo, useState } from 'react'
import { ArrowUpIcon, CopyIcon, HandIcon, PencilIcon, Trash2Icon, XIcon } from 'lucide-react'
import { Chat, ChatInputArea, ChatInputField, ChatInputSubmit, type ChatSubmitEvent } from '@/components/ui/chat'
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
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { Button } from '@/components/ui/button'
import { MessageLoading } from '@/components/ui/message-loading'
import MessageList, { type ListMessage, type ListPerson, type ListReaction } from '@/components/ui/scroll-area6'
import { errorToast, infoToast } from '@/components/ui/toast1'
import { MemberAvatar } from '@/components/app/member-avatar'
import { useChat, type ChatMessage } from '@/lib/chat'
import { useFlat } from '@/lib/store'

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏']
const HINT_KEY = 'rota.chat.actions-hint'
const hintSeen = () => {
  try {
    return localStorage.getItem(HINT_KEY) === '1'
  } catch {
    return true
  }
}
const FORMER: ListPerson = { name: 'Former flatmate', color: '#a3a3a3', avatarUrl: null }

/** The flat's group chat, the Chat tab: 21st Scroll Area message list + joyco Chat input */
export function ChatScreen() {
  const { state, user, apartment } = useFlat()
  const { messages, loading, missing, reactions, send, remove, edit, toggleReaction } = useChat()
  const [input, setInput] = useState('')
  const [acting, setActing] = useState<ChatMessage>()
  const [editing, setEditing] = useState<ChatMessage>()
  const [deleting, setDeleting] = useState<ChatMessage>()
  const [showHint, setShowHint] = useState(() => !hintSeen())
  const dismissHint = () => {
    setShowHint(false)
    try {
      localStorage.setItem(HINT_KEY, '1')
    } catch {
      /* private mode: show it again next time */
    }
  }

  const people = useMemo(() => new Map(state.members.map((m) => [m.id, m])), [state.members])
  const person = (id: string | null): ListPerson => (id && people.get(id)) || FORMER

  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages])
  const list: ListMessage[] = useMemo(
    () => messages.map((m) => ({ id: m.id, authorId: m.author, body: m.body, createdAt: m.created_at, edited: !!m.edited_at, pending: m.pending })),
    [messages],
  )

  // Reactions grouped per message and emoji, in the order they were first used
  const grouped = useMemo(() => {
    const out = new Map<string, ListReaction[]>()
    for (const r of reactions) {
      const rows = out.get(r.message_id) ?? []
      let row = rows.find((x) => x.emoji === r.emoji)
      if (!row) rows.push((row = { emoji: r.emoji, count: 0, mine: false, names: [] }))
      row.count++
      row.mine ||= r.user_id === user?.id
      row.names.push(r.user_id === user?.id ? 'You' : person(r.user_id).name)
      out.set(r.message_id, rows)
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reactions, people, user?.id])

  const focusInput = () =>
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message"]')
      el?.focus()
      el?.setSelectionRange(el.value.length, el.value.length)
    })

  const stopEditing = () => {
    setEditing(undefined)
    setInput('')
  }

  const onSubmit = (e: ChatSubmitEvent) => {
    if (editing) {
      const m = editing
      stopEditing()
      void edit(m.id, e.message)
      return
    }
    setInput('')
    void send(e.message)
  }

  const copy = async (m: ChatMessage) => {
    setActing(undefined)
    try {
      await navigator.clipboard.writeText(m.body)
      infoToast('Message copied')
    } catch {
      errorToast('Couldn’t copy that message')
    }
  }

  const react = (m: ChatMessage, emoji: string) => {
    setActing(undefined)
    void toggleReaction(m.id, emoji)
  }

  const mine = acting?.author === user?.id
  const myEmojis = new Set((acting && grouped.get(acting.id)?.filter((r) => r.mine).map((r) => r.emoji)) || [])

  return (
    <div className="flex h-full flex-col bg-muted/30">
      <header className="mx-auto flex w-full max-w-xl items-center gap-3 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-3">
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
        <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col gap-3 px-4 pb-3">
          <MessageList
            messages={list}
            meId={user?.id}
            person={person}
            reactionsFor={(id) => grouped.get(id) ?? []}
            onToggleReaction={(id, emoji) => void toggleReaction(id, emoji)}
            onOpenActions={(m) => {
              if (showHint) dismissHint()
              setActing(byId.get(m.id))
            }}
            placeholder={
              loading ? (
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
              ) : undefined
            }
          />

          <div>
            {showHint && !editing && !loading && !missing && messages.length > 0 && (
              <div role="status" className="mb-2 flex items-center gap-2 rounded-2xl border border-[#b79cff] bg-[#efe9ff] px-3 py-2 text-sm text-[#1a1420]">
                <HandIcon className="size-4 shrink-0" />
                <p className="min-w-0 flex-1 text-xs leading-snug">
                  Hold a message, or tap <span className="font-semibold">⋯</span>, to react, copy, edit or delete.
                </p>
                <button type="button" onClick={dismissHint} className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold hover:bg-white/60">
                  Got it
                </button>
              </div>
            )}
            {editing && (
              <div className="mb-2 flex items-center gap-2 rounded-2xl border bg-background px-3 py-2 text-sm">
                <PencilIcon className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1 leading-tight">
                  <p className="text-xs font-medium">Editing message</p>
                  <p className="truncate text-xs text-muted-foreground">{editing.body}</p>
                </div>
                <button type="button" onClick={stopEditing} className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted" aria-label="Cancel editing">
                  <XIcon className="size-4" />
                </button>
              </div>
            )}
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
              <ChatInputSubmit disabled={!input.trim() || missing || (!!editing && input.trim() === editing.body)}>
                <ArrowUpIcon className="size-[1.2em]" />
                <span className="sr-only">{editing ? 'Save edit' : 'Send'}</span>
              </ChatInputSubmit>
            </ChatInputArea>
          </div>
        </div>
      </Chat>

      <Drawer open={!!acting} onOpenChange={(o) => !o && setActing(undefined)}>
        <DrawerContent>
          <div className="mx-auto w-full max-w-md pb-[max(1rem,env(safe-area-inset-bottom))]">
            <DrawerHeader>
              <DrawerTitle>{mine ? 'Your message' : `${acting ? person(acting.author).name : ''}’s message`}</DrawerTitle>
              <DrawerDescription className="line-clamp-2">“{acting?.body}”</DrawerDescription>
            </DrawerHeader>
            <div className="flex justify-between gap-1 px-4 pb-3" role="group" aria-label="React">
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  aria-pressed={myEmojis.has(emoji)}
                  aria-label={`React with ${emoji}`}
                  onClick={() => acting && react(acting, emoji)}
                  className={`grid size-12 place-items-center rounded-full border text-2xl transition-colors ${myEmojis.has(emoji) ? 'border-[#b79cff] bg-[#efe9ff]' : 'bg-background hover:bg-muted'}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-2 px-4">
              <Button variant="outline" size="lg" className="justify-start gap-3" onClick={() => acting && void copy(acting)}>
                <CopyIcon className="size-4" /> Copy
              </Button>
              {mine && (
                <>
                  <Button
                    variant="outline"
                    size="lg"
                    className="justify-start gap-3"
                    onClick={() => {
                      if (!acting) return
                      setEditing(acting)
                      setInput(acting.body)
                      setActing(undefined)
                      focusInput()
                    }}
                  >
                    <PencilIcon className="size-4" /> Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="lg"
                    className="justify-start gap-3 text-destructive hover:text-destructive"
                    onClick={() => {
                      setDeleting(acting)
                      setActing(undefined)
                    }}
                  >
                    <Trash2Icon className="size-4" /> Delete
                  </Button>
                </>
              )}
            </div>
          </div>
        </DrawerContent>
      </Drawer>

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
                if (deleting) {
                  if (editing?.id === deleting.id) stopEditing()
                  void remove(deleting.id)
                }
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
