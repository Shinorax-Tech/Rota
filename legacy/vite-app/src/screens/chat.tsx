import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpIcon, CopyIcon, ImagePlusIcon, PencilIcon, Trash2Icon, XIcon } from 'lucide-react'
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
import ImagePreview from '@/components/ui/image-preview'
import { InputGroupAddon, InputGroupButton } from '@/components/ui/input-group'
import { MessageLoading } from '@/components/ui/message-loading'
import MessageList, { type ListMessage, type ListPerson, type ListReaction } from '@/components/ui/scroll-area6'
import { errorToast, infoToast } from '@/components/ui/toast1'
import { MemberAvatar } from '@/components/app/member-avatar'
import { useChat, type ChatMessage } from '@/lib/chat'
import { useFlat } from '@/lib/store'
import { usePhotoUrl } from '@/lib/photo'

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏']
const HINT_KEY = 'rota.chat.options-hint'
/** The faint "more options" label shows on the first visit and then every fourth one, until you've used the menu */
const shouldHint = () => {
  try {
    const seen = JSON.parse(localStorage.getItem(HINT_KEY) ?? '{}') as { opens?: number; used?: boolean }
    if (seen.used) return false
    const opens = (seen.opens ?? 0) + 1
    localStorage.setItem(HINT_KEY, JSON.stringify({ opens }))
    return opens === 1 || opens % 4 === 0
  } catch {
    return false
  }
}
const markUsed = () => {
  try {
    localStorage.setItem(HINT_KEY, JSON.stringify({ used: true }))
  } catch {
    /* private mode */
  }
}
/** A message's photo: thumbnail in the bubble, full-screen on tap (21st Image Preview) */
function ChatPhoto({ message }: { message?: ChatMessage }) {
  const url = usePhotoUrl(message?.photo, message?.localPhoto)
  return <ImagePreview src={url} alt="Photo in the flat chat" className="aspect-square w-56 max-w-full rounded-xl" />
}

/** What a message says, for places that show it as text */
const preview = (m?: ChatMessage) => (m ? m.body || (m.photo ? '📷 Photo' : '') : '')

const FORMER: ListPerson = { name: 'Former flatmate', color: '#a3a3a3', avatarUrl: null }

/** The flat's group chat, the Chat tab: 21st Scroll Area message list + joyco Chat input */
export function ChatScreen() {
  const { state, user, apartment } = useFlat()
  const { messages, loading, missing, reactions, send, sendPhoto, remove, edit, toggleReaction } = useChat()
  const [staged, setStaged] = useState<{ file: File; url: string }>()
  const fileInput = useRef<HTMLInputElement>(null)
  const stage = (file?: File) => {
    if (staged) URL.revokeObjectURL(staged.url)
    setStaged(file ? { file, url: URL.createObjectURL(file) } : undefined)
  }
  const sendStaged = (caption: string) => {
    if (!staged) return
    const { file, url } = staged
    setStaged(undefined)
    setInput('')
    void sendPhoto(file, caption).finally(() => URL.revokeObjectURL(url))
  }
  const [input, setInput] = useState('')
  const [acting, setActing] = useState<ChatMessage>()
  const [editing, setEditing] = useState<ChatMessage>()
  const [deleting, setDeleting] = useState<ChatMessage>()
  const [hint] = useState(shouldHint)
  const [hintOn, setHintOn] = useState(hint)
  useEffect(() => {
    if (!hint) return
    const t = window.setTimeout(() => setHintOn(false), 6000)
    return () => window.clearTimeout(t)
  }, [hint])

  const people = useMemo(() => new Map(state.members.map((m) => [m.id, m])), [state.members])
  const person = (id: string | null): ListPerson => (id && people.get(id)) || FORMER

  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages])
  const list: ListMessage[] = useMemo(
    () => messages.map((m) => ({ id: m.id, authorId: m.author, body: m.body, createdAt: m.created_at, edited: !!m.edited_at, pending: m.pending, hasPhoto: !!m.photo })),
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
    if (staged) return sendStaged(e.message)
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
            renderPhoto={(m) => <ChatPhoto message={byId.get(m.id)} />}
            hintId={hintOn ? messages.findLast((m) => !m.pending)?.id : undefined}
            onOpenActions={(m) => {
              markUsed()
              setHintOn(false)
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
            {staged && !editing && (
              <div className="mb-2 flex items-center gap-3 rounded-2xl border bg-background p-2 pr-3 text-sm">
                <img src={staged.url} alt="Photo to send" className="size-12 shrink-0 rounded-lg object-cover" />
                <p className="min-w-0 flex-1 text-xs text-muted-foreground">Add a caption if you like, then send.</p>
                <button type="button" onClick={() => stage()} className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted" aria-label="Remove photo">
                  <XIcon className="size-4" />
                </button>
              </div>
            )}
            {editing && (
              <div className="mb-2 flex items-center gap-2 rounded-2xl border bg-background px-3 py-2 text-sm">
                <PencilIcon className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1 leading-tight">
                  <p className="text-xs font-medium">Editing message</p>
                  <p className="truncate text-xs text-muted-foreground">{preview(editing)}</p>
                </div>
                <button type="button" onClick={stopEditing} className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted" aria-label="Cancel editing">
                  <XIcon className="size-4" />
                </button>
              </div>
            )}
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                stage(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <ChatInputArea className="bg-background">
              {!editing && (
                <InputGroupAddon align="inline-start" className="pl-2">
                  <InputGroupButton
                    type="button"
                    size="icon-sm"
                    className="size-9 rounded-full text-muted-foreground"
                    disabled={missing}
                    onClick={() => fileInput.current?.click()}
                    aria-label="Add a photo"
                  >
                    <ImagePlusIcon className="size-5" />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
              <ChatInputField
                multiline
                className={editing ? undefined : 'pl-1!'}
                placeholder={missing ? 'Chat isn’t on yet' : 'Message the flat'}
                aria-label="Message"
                maxLength={2000}
                enterKeyHint="send"
                disabled={missing}
                value={input}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setInput(e.target.value)}
              />
              <ChatInputSubmit
                disabled={missing || (!input.trim() && !staged) || (!!editing && input.trim() === editing.body)}
                type={staged && !editing && !input.trim() ? 'button' : 'submit'}
                onClick={staged && !editing && !input.trim() ? () => sendStaged('') : undefined}
              >
                <ArrowUpIcon className="size-[1.2em]" />
                <span className="sr-only">{editing ? 'Save edit' : staged ? 'Send photo' : 'Send'}</span>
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
              <DrawerDescription className="line-clamp-2">{acting?.body ? `“${acting.body}”` : preview(acting)}</DrawerDescription>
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
              {!!acting?.body && (
                <Button variant="outline" size="lg" className="justify-start gap-3" onClick={() => acting && void copy(acting)}>
                  <CopyIcon className="size-4" /> Copy
                </Button>
              )}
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
                    <PencilIcon className="size-4" /> {acting?.photo && !acting.body ? 'Add a caption' : 'Edit'}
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
            <AlertDialogDescription className="line-clamp-3">
              {deleting?.body ? `“${deleting.body}”` : preview(deleting)}
              {deleting?.photo ? ' The photo is deleted too.' : ''}
            </AlertDialogDescription>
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
