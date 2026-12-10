import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { COLORS, ensureSession, newApartmentId, rpcOrMissing, supabase } from '../supabase'
import { starterChores } from '../starter'
import { errorToast } from '@/components/ui/toast1'
import { notify } from '../push'
import { weekKeyOf } from '../rotation'
import { FLAT_PHOTOS } from '../photo'
import { EXTRA_COLS, emptyState, type Apartment, type Chore, type FlatState, type ExtraCollection, type ItemCollection, type JoinRequest, type Member, type Presence, type User } from '../types'

const ME_KEY = 'flat-tasks:user'
const INVITE_KEY = 'flat-tasks:invite'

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
  /** Deletes my account after checking the PIN, with an optional reason and note; returns an error message or null */
  deleteAccount(pin: string, feedback?: { reason?: string; note?: string }): Promise<string | null>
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
  /** Set my own Home / Out status (information only, the rota ignores it). Returns an error message or null */
  setPresence(status: Presence): Promise<string | null>
  /** Admins can make other members admins too, or take it back (needs the admin's own PIN). Returns an error message or null */
  setRole(memberIds: string[], role: 'admin' | 'member', pin: string): Promise<string | null>
  /** Admins take a flatmate out of the flat and its rotations (needs the admin's own PIN) */
  removeFlatmate(memberId: string, pin: string): Promise<string | null>
  /** Leave the flat. The creator hands it over first. Returns an error message or null */
  leaveApartment(): Promise<string | null>
  /** The creator hands the flat to a flatmate (needs the creator's PIN) */
  transferOwnership(to: string, pin: string): Promise<string | null>
  /** Admins: upload a new flat photo (an already cropped JPEG), or remove it with null. Returns an error message or null */
  setFlatPhoto(photo: Blob | null): Promise<string | null>

  put<C extends ItemCollection>(col: C, item: FlatState[C][number]): Promise<void>
  remove(col: ItemCollection, id: string): Promise<void>
}

const FlatContext = createContext<Ctx | null>(null)

/** What the membership functions (supabase/membership.sql) answer, in words */
const MEMBERSHIP_ERRORS: Record<string, string> = {
  bad_pin: 'That PIN doesn’t match.',
  locked: 'Too many wrong PINs. Wait a while and try again.',
  not_allowed: 'Only an admin can do that.',
  creator: 'The person who made the flat can’t be removed. They can hand it over first.',
  not_member: 'They aren’t in the flat any more.',
  hand_over: 'You made this flat, so hand it to a flatmate before you leave.',
  alone: 'You’re the only one here. Delete the apartment instead, or invite someone and hand it over.',
}

/** null when a membership function said ok, otherwise a message to show */
function membershipError(res: { missing: true } | { missing: false; data: string; error: { message: string } | null }) {
  if (res.missing) return 'This needs the latest Rota update in the database. Ask the app admin to run membership.sql.'
  if (res.error) return navigator.onLine ? res.error.message : 'You’re offline. Try again when you’re back online.'
  if (res.data === 'ok') return null
  return MEMBERSHIP_ERRORS[res.data] ?? 'That didn’t work. Try again in a moment.'
}

/** Apartments are private once the data is locked down, so ask the database function */
async function apartmentExists(id: string) {
  const res = await rpcOrMissing<boolean>('apartment_exists', { p_id: id })
  if (!res.missing) return !!res.data
  const { data } = await supabase.from('apartments').select('id').eq('id', id).maybeSingle()
  return !!data
}

export function FlatProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(() => localStorage.getItem(ME_KEY))
  const [ready, setReady] = useState(false)
  const [user, setUser] = useState<User>()
  const [apartment, setApartment] = useState<Apartment>()
  const [myRequest, setMyRequest] = useState<Ctx['myRequest']>()
  const [requests, setRequests] = useState<Ctx['requests']>([])
  const [state, setState] = useState<FlatState>(emptyState)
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
        localStorage.removeItem(ME_KEY)
        setUserId(null)
        setReady(true)
        return
      }
      if (!link.missing && link.data) linked.current = userId
    }
    const { data: u } = await supabase.from('users').select('*').eq('id', userId).maybeSingle()
    if (!u) {
      localStorage.removeItem(ME_KEY)
      setUserId(null)
      setReady(true)
      return
    }
    setUser(u)

    const { data: membership } = await supabase.from('apartment_members').select('apartment_id').eq('user_id', userId).limit(1).maybeSingle()
    if (!membership) {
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
    const memberCols = 'role, away, presence, presence_at, user:users(id, username, display_name, avatar_url, color)'
    const [apt, firstTry, items, reqs, extras] = await Promise.all([
      supabase.from('apartments').select('*').eq('id', aptId).single(),
      supabase.from('apartment_members').select(memberCols).eq('apartment_id', aptId).order('joined_at'),
      supabase.from('flat_items').select('col, data').eq('flat', aptId),
      supabase.from('join_requests').select('*, user:users(id, username, display_name, avatar_url, color)').eq('apartment_id', aptId).eq('status', 'pending').order('created_at'),
      // New features live in flat_extras; until that table exists this just comes back empty
      supabase.from('flat_extras').select('col, data').eq('flat', aptId),
    ])
    // Before presence.sql there are no status columns: load without them
    type MemberRow = { role: Member['role']; away: boolean; presence?: Member['presence']; presence_at?: string | null; user: unknown }
    let members = firstTry as unknown as { data: MemberRow[] | null; error: unknown }
    if (members.error)
      members = (await supabase
        .from('apartment_members')
        .select('role, away, user:users(id, username, display_name, avatar_url, color)')
        .eq('apartment_id', aptId)
        .order('joined_at')) as unknown as typeof members
    setApartment(apt.data ?? undefined)
    const next = emptyState()
    next.members = (members.data ?? []).map((m) => {
      const mu = m.user as User
      return {
        id: mu.id,
        name: mu.display_name,
        username: mu.username,
        avatarUrl: mu.avatar_url,
        color: mu.color,
        away: m.away,
        role: m.role,
        presence: m.presence ?? null,
        presenceAt: m.presence_at ? Date.parse(m.presence_at) : undefined,
      }
    })
    for (const r of items.data ?? []) (next[r.col as ItemCollection] as unknown[] | undefined)?.push(r.data)
    for (const r of extras.data ?? []) (next[r.col as ExtraCollection] as unknown[] | undefined)?.push(r.data)
    setState(next)
    setRequests((reqs.data ?? []) as Ctx['requests'])
    setReady(true)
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
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'apartments' }, reloadSoon)
      .subscribe()
    const onVisible = () => document.visibilityState === 'visible' && reloadSoon()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      void supabase.removeChannel(ch)
      document.removeEventListener('visibilitychange', onVisible)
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
      if (res.error === 'locked') return 'Too many wrong PINs. Wait a while and try again, or ask the app admin to unlock you.'
      if (!res.id) return 'That PIN doesn’t match. Try again.'
      setLoggedIn(res.id)
      return null
    },

    logout() {
      localStorage.removeItem(ME_KEY)
      setUserId(null)
      setState(emptyState())
      // Forget this phone's session; a fresh one starts at the next log-in
      void rpcOrMissing('log_out', {}).then(() => supabase.auth.signOut())
    },

    async deleteAccount(pin, feedback) {
      let res = await rpcOrMissing<string | boolean>('delete_account', { p_pin: pin, p_reason: feedback?.reason ?? null, p_note: feedback?.note?.trim() || null })
      // Before membership.sql only the PIN-only version exists
      if (res.missing) res = await rpcOrMissing<boolean>('delete_account', { p_pin: pin })
      if (res.missing) return 'Deleting accounts isn’t switched on yet.'
      if (res.error) return res.error.message
      if (res.data === false) return MEMBERSHIP_ERRORS.bad_pin
      if (typeof res.data === 'string' && res.data !== 'ok') return MEMBERSHIP_ERRORS[res.data] ?? res.data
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
      const { error } = await supabase.from('apartment_members').update({ away }).match({ apartment_id: apartment.id, user_id: memberId })
      if (error) saveFailed(error)
    },

    async setPresence(status) {
      if (!apartment || !user) return 'No apartment'
      const before = state.members.find((m) => m.id === user.id)
      setState((s) => ({ ...s, members: s.members.map((m) => (m.id === user.id ? { ...m, presence: status, presenceAt: Date.now() } : m)) }))
      const res = await rpcOrMissing<string>('set_presence', { p_flat: apartment.id, p_status: status })
      const err = res.missing
        ? 'Home and Out need the latest Rota update in the database. Ask the app admin to run presence.sql.'
        : res.error
          ? navigator.onLine
            ? res.error.message
            : 'You’re offline. Try again when you’re back online.'
          : res.data === 'ok'
            ? null
            : 'That didn’t work. Try again in a moment.'
      if (err && before)
        setState((s) => ({ ...s, members: s.members.map((m) => (m.id === user.id ? { ...m, presence: before.presence, presenceAt: before.presenceAt } : m)) }))
      return err
    },

    async setRole(memberIds, role, pin) {
      if (!apartment) return 'No apartment'
      const ids = memberIds.filter((id) => id !== apartment.admin_id) // the creator stays admin
      if (!ids.length) return null
      const res = await rpcOrMissing<string>('set_flatmate_role', { p_flat: apartment.id, p_users: ids, p_role: role, p_pin: pin })
      const err = membershipError(res)
      if (err) return err
      setState((s) => ({ ...s, members: s.members.map((m) => (ids.includes(m.id) ? { ...m, role } : m)) }))
      reloadSoon()
      return null
    },

    async removeFlatmate(memberId, pin) {
      if (!apartment) return 'No apartment'
      const res = await rpcOrMissing<string>('remove_flatmate', { p_flat: apartment.id, p_user: memberId, p_pin: pin })
      const err = membershipError(res)
      if (err) return err
      setState((s) => ({ ...s, members: s.members.filter((m) => m.id !== memberId) }))
      reloadSoon()
      return null
    },

    async leaveApartment() {
      if (!apartment || !user) return 'No apartment'
      const res = await rpcOrMissing<string>('leave_flat', { p_flat: apartment.id })
      if (res.missing) {
        // Before membership.sql: leave the old way (the rota already skips people who left)
        if (apartment.admin_id === user.id) return MEMBERSHIP_ERRORS.hand_over
        const { error } = await supabase.from('apartment_members').delete().match({ apartment_id: apartment.id, user_id: user.id })
        if (error) return error.message
      } else {
        const err = membershipError(res)
        if (err) return err
      }
      setState(emptyState())
      await load()
      return null
    },

    async transferOwnership(to, pin) {
      if (!apartment) return 'No apartment'
      const res = await rpcOrMissing<string>('transfer_ownership', { p_flat: apartment.id, p_to: to, p_pin: pin })
      const err = membershipError(res)
      if (err) return err
      setApartment({ ...apartment, admin_id: to })
      reloadSoon()
      return null
    },

    async setFlatPhoto(photo) {
      if (!apartment) return null
      const old = apartment.photo
      let path: string | null = null
      if (photo) {
        path = `${apartment.id}/${crypto.randomUUID()}.jpg`
        const up = await supabase.storage.from(FLAT_PHOTOS).upload(path, photo, { contentType: 'image/jpeg' })
        if (up.error) return 'The photo could not be uploaded. Try again in a moment.'
      }
      const { error } = await supabase.from('apartments').update({ photo: path }).eq('id', apartment.id)
      if (error) {
        if (path) void supabase.storage.from(FLAT_PHOTOS).remove([path])
        return 'The photo could not be saved. Try again in a moment.'
      }
      setApartment({ ...apartment, photo: path })
      // The old photo isn't needed any more
      if (old) void supabase.storage.from(FLAT_PHOTOS).remove([old])
      return null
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
