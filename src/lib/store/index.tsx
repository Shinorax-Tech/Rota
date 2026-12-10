import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { COLORS, ensureSession, newApartmentId, rpcOrMissing, supabase } from '../supabase'
import { starterChores } from '../starter'
import { errorToast } from '@/components/ui/toast1'
import { notify } from '../push'
import { weekKeyOf } from '../rotation'
import { EXTRA_COLS, emptyState, type Apartment, type Chore, type FlatState, type ExtraCollection, type ItemCollection, type JoinRequest, type Member, type User } from '../types'

const ME_KEY = 'flat-tasks:user'
const INVITE_KEY = 'flat-tasks:invite'

/**
 * The flat as it was last seen on this phone. The app opens straight onto it while the
 * fresh copy loads, so a slow connection doesn't mean a loading screen every time.
 */
const SNAPSHOT_KEY = (userId: string) => `rota:snapshot:${userId}`
type Snapshot = { v: 1; user: User; apartment: Apartment; state: FlatState; requests: Ctx['requests'] }
function readSnapshot(userId: string | null): Snapshot | null {
  if (!userId) return null
  try {
    const s = JSON.parse(localStorage.getItem(SNAPSHOT_KEY(userId)) ?? 'null') as Snapshot | null
    return s?.v === 1 && s.user?.id === userId ? { ...s, state: { ...emptyState(), ...s.state } } : null
  } catch {
    return null
  }
}
function writeSnapshot(userId: string, snap: Omit<Snapshot, 'v'> | null) {
  try {
    if (snap) localStorage.setItem(SNAPSHOT_KEY(userId), JSON.stringify({ v: 1, ...snap }))
    else localStorage.removeItem(SNAPSHOT_KEY(userId))
  } catch {
    // Storage full or blocked: the app still works, it just opens with a loading screen
  }
}

/** Pick up ?join=ABC123 from an invite link and keep it until the person is signed in */
function captureInvite() {
  const url = new URL(location.href)
  const id = url.searchParams.get('join')
  if (id) {
    sessionStorage.setItem(INVITE_KEY, id.toUpperCase())
    url.searchParams.delete('join')
    history.replaceState(null, '', url)
  }
}
captureInvite()

const tableFor = (col: ItemCollection) => ((EXTRA_COLS as string[]).includes(col) ? 'flat_extras' : 'flat_items')

export const normalizeUsername = (s: string) => s.trim().replace(/^@/, '').toLowerCase()

type Ctx = {
  /** First load finished */
  ready: boolean
  user?: User
  apartment?: Apartment
  /** My own request that is waiting for an admin */
  myRequest?: JoinRequest & { apartment?: Apartment }
  /** Requests to join my apartment (only filled for the admin) */
  requests: Array<JoinRequest & { user?: User }>
  invite: string | null
  state: FlatState
  me?: Member
  isAdmin: boolean

  signUp(input: { username: string; pin: string; avatarUrl: string | null }): Promise<string | null>
  logIn(username: string, pin: string): Promise<string | null>
  logout(): void
  /** Deletes my account after checking the PIN; returns an error message or null */
  deleteAccount(pin: string): Promise<string | null>
  /** Deletes the apartment and everything in it (creator only, needs the PIN) */
  deleteApartment(pin: string): Promise<string | null>
  updateUser(patch: Partial<Pick<User, 'avatar_url' | 'display_name'>>): Promise<void>
  changePin(oldPin: string, newPin: string): Promise<boolean>

  createApartment(name: string): Promise<string | null>
  requestJoin(apartmentId: string): Promise<string | null>
  /** Opened from an invite link: sends a join request for the admin to accept */
  joinByInvite(apartmentId: string): Promise<string | null>
  cancelRequest(): Promise<void>
  answerRequest(req: JoinRequest, accept: boolean): Promise<void>
  setAway(memberId: string, away: boolean): Promise<void>
  /** Admins can make other members admins too, or take it back */
  setRole(memberIds: string[], role: 'admin' | 'member'): Promise<void>
  leaveApartment(): Promise<void>

  put<C extends ItemCollection>(col: C, item: FlatState[C][number]): Promise<void>
  remove(col: ItemCollection, id: string): Promise<void>
}

const FlatContext = createContext<Ctx | null>(null)

/** Apartments are private once the data is locked down, so ask the database function */
async function apartmentExists(id: string) {
  const res = await rpcOrMissing<boolean>('apartment_exists', { p_id: id })
  if (!res.missing) return !!res.data
  const { data } = await supabase.from('apartments').select('id').eq('id', id).maybeSingle()
  return !!data
}

export function FlatProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(() => localStorage.getItem(ME_KEY))
  const [snapshot] = useState(() => readSnapshot(userId))
  const [ready, setReady] = useState(!!snapshot)
  const [user, setUser] = useState<User | undefined>(snapshot?.user)
  const [apartment, setApartment] = useState<Apartment | undefined>(snapshot?.apartment)
  const [myRequest, setMyRequest] = useState<Ctx['myRequest']>()
  const [requests, setRequests] = useState<Ctx['requests']>(snapshot?.requests ?? [])
  const [state, setState] = useState<FlatState>(() => snapshot?.state ?? emptyState())
  const [invite, setInvite] = useState<string | null>(() => sessionStorage.getItem(INVITE_KEY))
  const linked = useRef<string | null>(null)

  const load = useCallback(async () => {
    await ensureSession()
    if (!userId) {
      setUser(undefined)
      setApartment(undefined)
      setReady(true)
      return
    }
    // Keep a login from before the data lock-down; if it can't be kept, log in again with the PIN
    if (linked.current !== userId) {
      const link = await rpcOrMissing<boolean>('link_session', { p_user_id: userId })
      if (!link.missing && !link.error && link.data === false) {
        writeSnapshot(userId, null)
        localStorage.removeItem(ME_KEY)
        setUserId(null)
        setReady(true)
        return
      }
      if (!link.missing && link.data) linked.current = userId
    }
    const { data: u, error: userError } = await supabase.from('users').select('*').eq('id', userId).maybeSingle()
    // Offline or a flaky connection: keep showing what we have instead of logging out
    if (userError) {
      setReady(true)
      return
    }
    if (!u) {
      writeSnapshot(userId, null)
      localStorage.removeItem(ME_KEY)
      setUserId(null)
      setReady(true)
      return
    }
    setUser(u)

    const { data: membership, error: membershipError } = await supabase.from('apartment_members').select('apartment_id').eq('user_id', userId).limit(1).maybeSingle()
    if (membershipError) {
      setReady(true)
      return
    }
    if (!membership) {
      writeSnapshot(userId, null)
      setApartment(undefined)
      const { data: req } = await supabase
        .from('join_requests')
        .select('*, apartment:apartments(*)')
        .eq('user_id', userId)
        .neq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      setMyRequest(req ?? undefined)
      setReady(true)
      return
    }
    setMyRequest(undefined)
    const aptId = membership.apartment_id
    const [apt, members, items, reqs, extras] = await Promise.all([
      supabase.from('apartments').select('*').eq('id', aptId).single(),
      supabase.from('apartment_members').select('role, away, user:users(id, username, display_name, avatar_url, color)').eq('apartment_id', aptId).order('joined_at'),
      supabase.from('flat_items').select('col, data').eq('flat', aptId),
      supabase.from('join_requests').select('*, user:users(id, username, display_name, avatar_url, color)').eq('apartment_id', aptId).eq('status', 'pending').order('created_at'),
      // New features live in flat_extras; until that table exists this just comes back empty
      supabase.from('flat_extras').select('col, data').eq('flat', aptId),
    ])
    if (apt.error || members.error || items.error) {
      setReady(true)
      return
    }
    setApartment(apt.data ?? undefined)
    const next = emptyState()
    next.members = (members.data ?? []).map((m) => {
      const mu = m.user as unknown as User
      return { id: mu.id, name: mu.display_name, username: mu.username, avatarUrl: mu.avatar_url, color: mu.color, away: m.away, role: m.role }
    })
    for (const r of items.data ?? []) (next[r.col as ItemCollection] as unknown[] | undefined)?.push(r.data)
    for (const r of extras.data ?? []) (next[r.col as ExtraCollection] as unknown[] | undefined)?.push(r.data)
    setState(next)
    setRequests((reqs.data ?? []) as Ctx['requests'])
    setReady(true)
    // Only a complete load is kept; a failed query would otherwise save an empty flat
    if (apt.data)
      writeSnapshot(userId, { user: u, apartment: apt.data, state: next, requests: (reqs.data ?? []) as Ctx['requests'] })
  }, [userId])

  // Reload on any change in the database, batched
  const timer = useRef<number>(undefined)
  const reloadSoon = useCallback(() => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void load(), 250)
  }, [load])

  /** A change didn't reach the database: say so and show what is really saved */
  const saveFailed = (error: { message: string }) => {
    console.error('Save failed', error)
    errorToast('That didn’t save', navigator.onLine ? 'Try again in a moment.' : 'You’re offline. Try again when you’re back online.')
    reloadSoon()
  }

  useEffect(() => {
    void load()
    if (!userId) return
    const ch = supabase
      .channel(`flat-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'flat_items' }, reloadSoon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'flat_extras' }, reloadSoon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'apartment_members' }, reloadSoon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'join_requests' }, reloadSoon)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'users' }, reloadSoon)
      .subscribe()
    const onVisible = () => document.visibilityState === 'visible' && reloadSoon()
    document.addEventListener('visibilitychange', onVisible)
    // Back from a dead spot: catch up straight away
    window.addEventListener('online', reloadSoon)
    return () => {
      void supabase.removeChannel(ch)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', reloadSoon)
    }
  }, [userId, load, reloadSoon])

  const setLoggedIn = (id: string) => {
    localStorage.setItem(ME_KEY, id)
    setReady(false)
    setUserId(id)
  }

  /** Adds a person to the apartment and to every chore's rotation */
  const addMember = async (aptId: string, uid: string, role: 'admin' | 'member' = 'member') => {
    const { error } = await supabase.from('apartment_members').upsert({ apartment_id: aptId, user_id: uid, role }, { ignoreDuplicates: true })
    if (error) return error.message
    const { data } = await supabase.from('flat_items').select('id, data').eq('flat', aptId).eq('col', 'chores')
    // Add the newcomer, then spread the chores out so people don't all have the same week:
    // chore i starts with person i, counted from this week
    const thisWeek = weekKeyOf(new Date())
    const updates = (data ?? [])
      .map((r) => r.data as Chore)
      .sort((a, b) => a.createdAt - b.createdAt)
      .filter((c) => !c.rotation.includes(uid))
      .map((c, i) => {
        const r = [...c.rotation, uid]
        // Chores that don't come every week keep their dates; the newcomer joins the end
        if ((c.repeat ?? 'weekly') !== 'weekly') return { flat: aptId, col: 'chores', id: c.id, data: { ...c, rotation: r } }
        const k = i % r.length
        return { flat: aptId, col: 'chores', id: c.id, data: { ...c, rotation: [...r.slice(k), ...r.slice(0, k)], anchorWeek: thisWeek } }
      })
    if (updates.length) await supabase.from('flat_items').upsert(updates)
    return null
  }

  const clearInvite = () => {
    sessionStorage.removeItem(INVITE_KEY)
    setInvite(null)
  }

  const me = state.members.find((m) => m.id === user?.id)

  const value: Ctx = {
    ready,
    user,
    apartment,
    myRequest,
    requests,
    invite,
    state,
    me,
    // The creator is always an admin; others become admins when promoted
    isAdmin: !!apartment && (apartment.admin_id === user?.id || me?.role === 'admin'),

    async signUp({ username, pin, avatarUrl }) {
      const name = normalizeUsername(username)
      if (!/^[a-z0-9_.]{2,24}$/.test(name)) return 'Your username needs 2–24 letters or numbers (dots and underscores are fine).'
      if (!/^\d{4}$/.test(pin)) return 'Your PIN needs exactly 4 digits.'
      await ensureSession()
      // The PIN is hashed and stored server-side; the app never reads it back
      const { data, error } = await supabase.rpc('sign_up', {
        p_username: name,
        p_display_name: username.trim().replace(/^@/, '').slice(0, 40),
        p_pin: pin,
        p_avatar_url: avatarUrl,
        p_color: COLORS[Math.floor(Math.random() * COLORS.length)],
      })
      if (error) return error.code === '23505' ? `@${name} is taken. Try another name or log in.` : error.message
      setLoggedIn(data as string)
      return null
    },

    async logIn(username, pin) {
      const name = normalizeUsername(username)
      await ensureSession()
      const { data, error } = await supabase.rpc('log_in', { p_username: name, p_pin: pin })
      if (error) return error.message
      const res = data as { id?: string; error?: 'no_user' | 'bad_pin' | 'locked' }
      if (res.error === 'no_user') return `There’s no account called @${name}.`
      if (res.error === 'locked') return 'Too many wrong PINs. Wait 5 minutes and try again.'
      if (!res.id) return 'That PIN doesn’t match. Try again.'
      setLoggedIn(res.id)
      return null
    },

    logout() {
      if (userId) writeSnapshot(userId, null)
      localStorage.removeItem(ME_KEY)
      setUserId(null)
      setState(emptyState())
      // Forget this phone's session; a fresh one starts at the next log-in
      void rpcOrMissing('log_out', {}).then(() => supabase.auth.signOut())
    },

    async deleteAccount(pin) {
      const res = await rpcOrMissing<boolean>('delete_account', { p_pin: pin })
      if (res.missing) return 'Deleting accounts isn’t switched on yet.'
      if (res.error) return res.error.message
      if (!res.data) return 'That PIN doesn’t match.'
      if (userId) writeSnapshot(userId, null)
      localStorage.removeItem(ME_KEY)
      setUserId(null)
      setState(emptyState())
      await supabase.auth.signOut()
      return null
    },

    async deleteApartment(pin) {
      if (!apartment) return 'No apartment'
      const res = await rpcOrMissing<boolean>('delete_apartment', { p_id: apartment.id, p_pin: pin })
      if (res.missing) return 'Deleting apartments isn’t switched on yet.'
      if (res.error) return res.error.message
      if (!res.data) return 'That PIN doesn’t match.'
      setState(emptyState())
      await load()
      return null
    },

    async updateUser(patch) {
      if (!user) return
      await supabase.from('users').update(patch).eq('id', user.id)
      await load()
    },

    async changePin(oldPin, newPin) {
      if (!user) return false
      const { data } = await supabase.rpc('set_pin', { p_user_id: user.id, p_old_pin: oldPin, p_new_pin: newPin })
      return data === true
    },

    async createApartment(name) {
      if (!user) return 'Not signed in'
      for (let attempt = 0; attempt < 5; attempt++) {
        const id = newApartmentId()
        const { error } = await supabase.from('apartments').insert({ id, name: name.trim(), admin_id: user.id })
        if (error?.code === '23505') continue
        if (error) return error.message
        const member = await supabase.from('apartment_members').insert({ apartment_id: id, user_id: user.id, role: 'admin' })
        if (member.error) return member.error.message
        await supabase.from('flat_items').insert(starterChores(user.id).map((c) => ({ flat: id, col: 'chores', id: c.id, data: c })))
        clearInvite()
        await load()
        return null
      }
      return 'Could not create an apartment ID. Try again.'
    },

    async requestJoin(raw) {
      if (!user) return 'Not signed in'
      const id = raw.trim().toUpperCase()
      if (!(await apartmentExists(id))) return `No apartment with the ID ${id}.`
      const { data: req, error } = await supabase
        .from('join_requests')
        .upsert({ apartment_id: id, user_id: user.id, status: 'pending', created_at: new Date().toISOString() }, { onConflict: 'apartment_id,user_id' })
        .select('id')
        .single()
      if (error) return error.message
      notify({ kind: 'join_request', id: req.id })
      await load()
      return null
    },

    async joinByInvite(raw) {
      if (!user) return 'Not signed in'
      const id = raw.trim().toUpperCase()
      const exists = await apartmentExists(id)
      clearInvite()
      if (!exists) return `The invite link points to an apartment that doesn’t exist (${id}).`
      // The link sends a join request; an admin still accepts it
      return value.requestJoin(id)
    },

    async cancelRequest() {
      if (!myRequest) return
      await supabase.from('join_requests').delete().eq('id', myRequest.id)
      await load()
    },

    async answerRequest(req, accept) {
      if (accept) {
        const err = await addMember(req.apartment_id, req.user_id)
        if (err) {
          errorToast('Couldn’t add them', err)
          return load()
        }
        notify({ kind: 'member_joined', flat: req.apartment_id, user: req.user_id })
      }
      await supabase.from('join_requests').update({ status: accept ? 'approved' : 'declined' }).eq('id', req.id)
      await load()
    },

    async setAway(memberId, away) {
      if (!apartment) return
      setState((s) => ({ ...s, members: s.members.map((m) => (m.id === memberId ? { ...m, away } : m)) }))
      await supabase.from('apartment_members').update({ away }).match({ apartment_id: apartment.id, user_id: memberId })
    },

    async setRole(memberIds, role) {
      if (!apartment) return
      const ids = memberIds.filter((id) => id !== apartment.admin_id) // the creator stays admin
      if (!ids.length) return
      setState((s) => ({ ...s, members: s.members.map((m) => (ids.includes(m.id) ? { ...m, role } : m)) }))
      await supabase.from('apartment_members').update({ role }).eq('apartment_id', apartment.id).in('user_id', ids)
    },

    async leaveApartment() {
      if (!apartment || !user) return
      await supabase.from('apartment_members').delete().match({ apartment_id: apartment.id, user_id: user.id })
      await load()
    },

    async put(col, item) {
      if (!apartment) return
      // optimistic
      setState((s) => ({ ...s, [col]: [...(s[col] as Array<{ id: string }>).filter((x) => x.id !== item.id), item] }))
      const table = tableFor(col)
      const { error } = await supabase.from(table).upsert({ flat: apartment.id, col, id: item.id, data: item, updated_at: new Date().toISOString() })
      if (error) saveFailed(error)
    },

    async remove(col, id) {
      if (!apartment) return
      setState((s) => ({ ...s, [col]: (s[col] as Array<{ id: string }>).filter((x) => x.id !== id) }))
      const { error } = await supabase.from(tableFor(col)).delete().match({ flat: apartment.id, col, id })
      if (error) saveFailed(error)
    },
  }

  return <FlatContext.Provider value={value}>{children}</FlatContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useFlat() {
  const ctx = useContext(FlatContext)
  if (!ctx) throw new Error('useFlat outside FlatProvider')
  return ctx
}
