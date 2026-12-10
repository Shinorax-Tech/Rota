import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import { notify } from './push'
import { useFlat } from './store'
import { errorToast } from '@/components/ui/toast1'

/** One message in the flat's group chat (table flat_messages, see supabase/chat.sql) */
export type ChatMessage = {
  id: string
  flat: string
  author: string | null
  body: string
  created_at: string
  /** Shown while it's being sent */
  pending?: boolean
}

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
  open: boolean
  setOpen(open: boolean): void
  send(body: string): Promise<boolean>
  remove(id: string): Promise<void>
}

const Ctx = createContext<ChatCtx | null>(null)

const sortByTime = (a: ChatMessage, b: ChatMessage) => a.created_at.localeCompare(b.created_at)

/** Opening the chat from a notification: /?chat */
const wantsChat = () => new URLSearchParams(location.search).has('chat')

export function ChatProvider({ children }: { children: ReactNode }) {
  const { apartment, user } = useFlat()
  const flat = apartment?.id
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const [open, setOpenState] = useState(wantsChat)
  const [readAt, setReadAt] = useState('')

  // Forget the ?chat from a notification once it has opened the chat
  useEffect(() => {
    if (wantsChat()) {
      const url = new URL(location.href)
      url.searchParams.delete('chat')
      history.replaceState(history.state, '', url)
    }
  }, [])

  useEffect(() => {
    if (flat) setReadAt(localStorage.getItem(readKey(flat)) ?? '')
  }, [flat])

  const load = useCallback(async () => {
    if (!flat) return
    const { data, error } = await supabase
      .from('flat_messages')
      .select('id, flat, author, body, created_at')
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
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev.map((x) => (x.id === m.id ? m : x)) : [...prev, m].sort(sortByTime)))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'flat_messages' }, (p) => {
        const id = (p.old as { id?: string }).id
        if (id) setMessages((prev) => prev.filter((x) => x.id !== id))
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

  // The phone's back button closes the chat instead of leaving the app
  const openRef = useRef(open)
  useEffect(() => {
    openRef.current = open
  }, [open])
  const setOpen = useCallback((next: boolean) => {
    if (next === openRef.current) return
    if (next) history.pushState({ rotaChat: true }, '')
    else if (history.state?.rotaChat) return history.back() // popstate below closes it
    setOpenState(next)
  }, [])
  useEffect(() => {
    const onPop = () => setOpenState(!!history.state?.rotaChat)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const send = useCallback(
    async (raw: string) => {
      const body = raw.trim().slice(0, 2000)
      if (!flat || !user || !body) return false
      const id = crypto.randomUUID()
      const temp: ChatMessage = { id, flat, author: user.id, body, created_at: new Date().toISOString(), pending: true }
      setMessages((prev) => [...prev, temp])
      const { data, error } = await supabase.from('flat_messages').insert({ id, flat, author: user.id, body }).select('id, flat, author, body, created_at').single()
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

  const remove = useCallback(async (id: string) => {
    let removed: ChatMessage | undefined
    setMessages((prev) => {
      removed = prev.find((m) => m.id === id)
      return prev.filter((m) => m.id !== id)
    })
    const { error } = await supabase.from('flat_messages').delete().eq('id', id)
    if (error) {
      if (removed) setMessages((prev) => [...prev, removed!].sort(sortByTime))
      errorToast('Couldn’t delete that', 'Try again in a moment.')
    }
  }, [])

  const value: ChatCtx = { messages, loading, missing, unread, open, setOpen, send, remove }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useChat() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useChat outside ChatProvider')
  return ctx
}
