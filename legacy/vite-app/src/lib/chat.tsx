import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import { notify } from './push'
import { useFlat } from './store'
import { errorToast } from '@/components/ui/toast1'
import { CHAT_PHOTOS, compressPhoto } from './photo'

/** One message in the flat's group chat (table flat_messages, see supabase/chat.sql) */
export type ChatMessage = {
  id: string
  flat: string
  author: string | null
  body: string
  created_at: string
  /** Set by the server when the text was changed (chat-actions.sql) */
  edited_at?: string | null
  /** Storage path of an attached photo, "<flat>/<id>.jpg" (chat-photos.sql) */
  photo?: string | null
  /** On my phone only: the photo while it uploads */
  localPhoto?: string
  /** Shown while it's being sent */
  pending?: boolean
}

/** One person's emoji on one message (table flat_message_reactions, see supabase/chat-actions.sql) */
export type ChatReaction = { message_id: string; flat: string; user_id: string; emoji: string }

const reactionKey = (r: Pick<ChatReaction, 'message_id' | 'user_id' | 'emoji'>) => `${r.message_id}|${r.user_id}|${r.emoji}`

/** How many past messages a phone loads */
const HISTORY = 300
const readKey = (flat: string) => `rota:chat-read:${flat}`

type ChatCtx = {
  /** Oldest first */
  messages: ChatMessage[]
  loading: boolean
  /** The table isn't there yet (chat.sql not run) */
  missing: boolean
  /** Messages from others since I last looked */
  unread: number
  /** The Chat tab is on screen */
  open: boolean
  /** All reactions on the loaded messages */
  reactions: ChatReaction[]
  /** Editing and reactions need chat-actions.sql; false until it has been run */
  actionsReady: boolean
  send(body: string): Promise<boolean>
  /** Shrink and upload a photo, then post it with an optional caption */
  sendPhoto(file: Blob, caption: string): Promise<boolean>
  remove(id: string): Promise<void>
  /** Change the text of one of my messages */
  edit(id: string, body: string): Promise<boolean>
  /** Add my emoji to a message, or take it off again */
  toggleReaction(messageId: string, emoji: string): Promise<void>
}

const Ctx = createContext<ChatCtx | null>(null)

const sortByTime = (a: ChatMessage, b: ChatMessage) => a.created_at.localeCompare(b.created_at)

export function ChatProvider({ open, children }: { open: boolean; children: ReactNode }) {
  const { apartment, user } = useFlat()
  const flat = apartment?.id
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const [readAt, setReadAt] = useState('')
  const [reactions, setReactions] = useState<ChatReaction[]>([])
  const [actionsReady, setActionsReady] = useState(false)

  useEffect(() => {
    if (flat) setReadAt(localStorage.getItem(readKey(flat)) ?? '')
  }, [flat])

  const load = useCallback(async () => {
    if (!flat) return
    const { data, error } = await supabase
      .from('flat_messages')
      // '*' so the list still loads before chat-actions.sql adds edited_at
      .select('*')
      .eq('flat', flat)
      .order('created_at', { ascending: false })
      .limit(HISTORY)
    if (error) {
      // 42P01 / PGRST205: the table doesn't exist yet
      if (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|could not find the table/i.test(error.message)) setMissing(true)
      else console.error('Chat load failed', error)
    } else {
      setMissing(false)
      // Keep messages still being sent
      setMessages((prev) => [...(data as ChatMessage[]).reverse(), ...prev.filter((m) => m.pending)])
      const r = await supabase.from('flat_message_reactions').select('message_id, flat, user_id, emoji').eq('flat', flat)
      setActionsReady(!r.error)
      setReactions(r.error ? [] : (r.data as ChatReaction[]))
    }
    setLoading(false)
  }, [flat])

  useEffect(() => {
    if (!flat) return
    setMessages([])
    setLoading(true)
    void load()
    const ch = supabase
      .channel(`chat-${flat}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'flat_messages', filter: `flat=eq.${flat}` }, (p) => {
        const m = p.new as ChatMessage
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev.map((x) => (x.id === m.id ? { ...m, localPhoto: x.localPhoto } : x)) : [...prev, m].sort(sortByTime)))
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'flat_messages', filter: `flat=eq.${flat}` }, (p) => {
        const m = p.new as ChatMessage
        setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, ...m } : x)))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'flat_messages' }, (p) => {
        const id = (p.old as { id?: string }).id
        if (id) {
          setMessages((prev) => prev.filter((x) => x.id !== id))
          setReactions((prev) => prev.filter((r) => r.message_id !== id))
        }
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'flat_message_reactions', filter: `flat=eq.${flat}` }, (p) => {
        const r = p.new as ChatReaction
        setReactions((prev) => (prev.some((x) => reactionKey(x) === reactionKey(r)) ? prev : [...prev, r]))
      })
      // A removed reaction only carries its key (message, person, emoji), which is all we need
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'flat_message_reactions' }, (p) => {
        const r = p.old as Partial<ChatReaction>
        if (r.message_id && r.user_id && r.emoji) setReactions((prev) => prev.filter((x) => reactionKey(x) !== reactionKey(r as ChatReaction)))
      })
      .subscribe()
    // Catch up on anything missed while the phone was asleep
    const onVisible = () => document.visibilityState === 'visible' && void load()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      void supabase.removeChannel(ch)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [flat, load])

  const markRead = useCallback(() => {
    if (!flat) return
    const last = messages.filter((m) => !m.pending).at(-1)?.created_at
    if (!last || last <= readAt) return
    localStorage.setItem(readKey(flat), last)
    setReadAt(last)
  }, [flat, messages, readAt])

  // While the chat is on screen, everything in it counts as read
  useEffect(() => {
    if (open && document.visibilityState === 'visible') markRead()
  }, [open, markRead])

  const unread = useMemo(
    () => (open ? 0 : messages.filter((m) => !m.pending && m.author !== user?.id && m.created_at > readAt).length),
    [open, messages, user?.id, readAt],
  )

  const send = useCallback(
    async (raw: string) => {
      const body = raw.trim().slice(0, 2000)
      if (!flat || !user || !body) return false
      const id = crypto.randomUUID()
      const temp: ChatMessage = { id, flat, author: user.id, body, created_at: new Date().toISOString(), pending: true }
      setMessages((prev) => [...prev, temp])
      const { data, error } = await supabase.from('flat_messages').insert({ id, flat, author: user.id, body }).select('*').single()
      if (error) {
        console.error('Chat send failed', error)
        setMessages((prev) => prev.filter((m) => m.id !== id))
        errorToast('Message not sent', navigator.onLine ? 'Try again in a moment.' : 'You’re offline. Try again when you’re back online.')
        return false
      }
      setMessages((prev) => prev.map((m) => (m.id === id ? (data as ChatMessage) : m)).sort(sortByTime))
      notify({ kind: 'chat', flat, id })
      return true
    },
    [flat, user],
  )

  const sendPhoto = useCallback(
    async (file: Blob, raw: string) => {
      if (!flat || !user) return false
      const body = raw.trim().slice(0, 2000)
      const id = crypto.randomUUID()
      const photo = `${flat}/${id}.jpg`
      let blob: Blob
      try {
        blob = await compressPhoto(file)
      } catch (e) {
        console.error('Photo compress failed', e)
        errorToast('Couldn’t read that photo', 'Try a different one.')
        return false
      }
      const localPhoto = URL.createObjectURL(blob)
      const temp: ChatMessage = { id, flat, author: user.id, body, photo, localPhoto, created_at: new Date().toISOString(), pending: true }
      setMessages((prev) => [...prev, temp])
      const fail = (title: string, detail?: string) => {
        setMessages((prev) => prev.filter((m) => m.id !== id))
        URL.revokeObjectURL(localPhoto)
        errorToast(title, detail ?? (navigator.onLine ? 'Try again in a moment.' : 'You’re offline. Try again when you’re back online.'))
        return false
      }
      const up = await supabase.storage.from(CHAT_PHOTOS).upload(photo, blob, { contentType: 'image/jpeg', upsert: false })
      if (up.error) {
        console.error('Photo upload failed', up.error)
        return fail('Photo not sent', /bucket|not found/i.test(up.error.message) ? 'Photos aren’t switched on yet.' : undefined)
      }
      const { data, error } = await supabase.from('flat_messages').insert({ id, flat, author: user.id, body, photo }).select('*').single()
      if (error) {
        console.error('Photo message failed', error)
        void supabase.storage.from(CHAT_PHOTOS).remove([photo])
        return fail('Photo not sent', /photo/i.test(error.message) ? 'Photos aren’t switched on yet.' : undefined)
      }
      // Keep showing the local copy so the bubble doesn't flicker while the link loads
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...(data as ChatMessage), localPhoto } : m)).sort(sortByTime))
      notify({ kind: 'chat', flat, id })
      return true
    },
    [flat, user],
  )

  const remove = useCallback(async (id: string) => {
    let removed: ChatMessage | undefined
    setMessages((prev) => {
      removed = prev.find((m) => m.id === id)
      return prev.filter((m) => m.id !== id)
    })
    // The photo goes first: once the message is gone, the rules can't tell it was mine
    const photo = removed?.photo ?? messages.find((m) => m.id === id)?.photo
    if (photo) await supabase.storage.from(CHAT_PHOTOS).remove([photo])
    const { error } = await supabase.from('flat_messages').delete().eq('id', id)
    if (error) {
      if (removed) setMessages((prev) => [...prev, removed!].sort(sortByTime))
      errorToast('Couldn’t delete that', 'Try again in a moment.')
    }
  }, [messages])

  const edit = useCallback(
    async (id: string, raw: string) => {
      const body = raw.trim().slice(0, 2000)
      const before = messages.find((m) => m.id === id)
      if (!before || !body || body === before.body) return !!before
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, body, edited_at: new Date().toISOString() } : m)))
      const { data, error } = await supabase.from('flat_messages').update({ body }).eq('id', id).select('*').maybeSingle()
      if (error || !data) {
        console.error('Chat edit failed', error)
        setMessages((prev) => prev.map((m) => (m.id === id ? before : m)))
        errorToast('Couldn’t save your edit', actionsReady ? 'Try again in a moment.' : 'Editing isn’t switched on yet.')
        return false
      }
      setMessages((prev) => prev.map((m) => (m.id === id ? (data as ChatMessage) : m)))
      return true
    },
    [messages, actionsReady],
  )

  const toggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      if (!flat || !user) return
      const mine: ChatReaction = { message_id: messageId, flat, user_id: user.id, emoji }
      const had = reactions.some((r) => reactionKey(r) === reactionKey(mine))
      setReactions((prev) => (had ? prev.filter((r) => reactionKey(r) !== reactionKey(mine)) : [...prev, mine]))
      const { error } = had
        ? await supabase.from('flat_message_reactions').delete().match({ message_id: messageId, user_id: user.id, emoji })
        : await supabase.from('flat_message_reactions').insert(mine)
      if (error) {
        console.error('Chat reaction failed', error)
        setReactions((prev) => (had ? [...prev, mine] : prev.filter((r) => reactionKey(r) !== reactionKey(mine))))
        errorToast('Couldn’t save that reaction', actionsReady ? 'Try again in a moment.' : 'Reactions aren’t switched on yet.')
      }
    },
    [flat, user, reactions, actionsReady],
  )

  const value: ChatCtx = { messages, loading, missing, unread, open, reactions, actionsReady, send, sendPhoto, remove, edit, toggleReaction }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useChat() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useChat outside ChatProvider')
  return ctx
}
