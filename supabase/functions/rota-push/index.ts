// Rota push sender (Supabase Edge Function, free tier).
// POST {"kind":"daily"}                         from the daily cron job (needs x-rota-cron)
// POST {"kind":"join_request","id":"<uuid>"}    after someone asks to join an apartment
// POST {"kind":"swap","flat":"ABC123","id":"…"} after a swap is asked for or answered
// POST {"kind":"reaction","flat","id"}          someone reacted to what you did
// POST {"kind":"shopping","flat","id"}          something new on the shopping list
// POST {"kind":"expense","flat","id"}           a new expense you share, or a payback
// POST {"kind":"member_joined","flat","user"}   someone joined the house
// POST {"kind":"finished","flat","user","week"} someone ticked their last job of the week
// POST {"kind":"chat","flat","id"}              a new message in the flat's group chat
// It looks everything up itself, so callers can't choose who gets what text.
// Calls from the app must carry a flatmate's session token (supabase-js adds it).
//
// Pass C (custom repeats): chores can now repeat every N days, weeks or months. The
// rotation below follows the app's occurrences() in src/lib/rotation.ts.
import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const KINDS = ['chores', 'swaps', 'joins', 'reactions', 'shopping', 'money', 'members', 'finished', 'chat'] as const
type Kind = (typeof KINDS)[number]
type Prefs = { master: boolean } & Record<Kind, boolean>
const DEFAULT_PREFS = Object.fromEntries([['master', true], ...KINDS.map((k) => [k, true])]) as Prefs
type Msg = { title: string; body: string; tag: string; url?: string }

let secrets: Record<string, string> | null = null
async function loadSecrets() {
  if (secrets) return secrets
  const { data, error } = await db.from('app_secrets').select('name, value')
  if (error) throw error
  const s: Record<string, string> = Object.fromEntries((data ?? []).map((r) => [r.name, r.value]))
  webpush.setVapidDetails('mailto:rota@example.com', s.vapid_public, s.vapid_private)
  secrets = s // only remember them once the keys are known to work
  return secrets
}

async function prefsFor(flat: string, userIds: string[]) {
  const { data } = await db.from('flat_extras').select('id, data').eq('flat', flat).eq('col', 'prefs').in('id', userIds)
  const map = new Map<string, Prefs>((data ?? []).map((r) => [r.id, { ...DEFAULT_PREFS, ...r.data }]))
  return (id: string) => map.get(id) ?? DEFAULT_PREFS
}

async function send(userId: string, msg: Msg) {
  const { data: subs } = await db.from('push_subs').select('endpoint, sub').eq('user_id', userId)
  let sent = 0
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification(s.sub, JSON.stringify(msg), { TTL: 60 * 60 * 12 })
      sent++
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode
      if (code === 404 || code === 410) await db.from('push_subs').delete().eq('endpoint', s.endpoint)
      else console.error('push failed', code, (e as Error).message)
    }
  }
  return sent
}

// ── Dates in Germany ─────────────────────────────────────────────────────
function berlinToday() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const d = new Date(`${parts}T00:00:00Z`)
  const weekday = ((d.getUTCDay() + 6) % 7) + 1 // 1 = Monday
  const monday = new Date(d.getTime() - (weekday - 1) * 86400000)
  return { day: parts, weekday, weekKey: monday.toISOString().slice(0, 10) }
}
const DAY = 86400000
const utc = (s: string) => new Date(`${s}T00:00:00Z`)
const iso = (d: Date) => d.toISOString().slice(0, 10)
const addDays = (s: string, n: number) => iso(new Date(utc(s).getTime() + n * DAY))
const daysBetween = (a: string, b: string) => Math.round((utc(a).getTime() - utc(b).getTime()) / DAY)
const weeksBetween = (a: string, b: string) => Math.round(daysBetween(a, b) / 7)
const mondayOf = (s: string) => addDays(s, -((utc(s).getUTCDay() + 6) % 7))
const monthNo = (d: Date) => d.getUTCFullYear() * 12 + d.getUTCMonth()
const mod = (n: number, m: number) => ((n % m) + m) % m

type Chore = {
  id: string
  title: string
  dueWeekday: number
  rotation: string[]
  anchorWeek: string
  repeat?: 'weekly' | 'fortnightly' | 'monthly' | 'custom'
  custom?: { every: number; unit: 'day' | 'week' | 'month'; monthDay?: number }
  anchorDate?: string
}
type Occ = { day: string; turn: number; key: string }

/** Same rule as the app's occurrences(): every time this chore comes round in the week starting at weekKey */
function occurrences(chore: Chore, weekKey: string): Occ[] {
  const due = addDays(weekKey, chore.dueWeekday - 1)
  const n = weeksBetween(weekKey, chore.anchorWeek)
  const repeat = chore.repeat ?? 'weekly'
  if (repeat === 'weekly') return [{ day: due, turn: n, key: weekKey }]
  if (repeat === 'fortnightly') return n % 2 === 0 ? [{ day: due, turn: n / 2, key: weekKey }] : []
  if (repeat === 'monthly') {
    if (utc(due).getUTCDate() > 7) return []
    const anchorDue = utc(addDays(chore.anchorWeek, chore.dueWeekday - 1))
    return [{ day: due, turn: monthNo(utc(due)) - (monthNo(anchorDue) + (anchorDue.getUTCDate() > 7 ? 1 : 0)), key: weekKey }]
  }
  const c = chore.custom ?? { every: 1, unit: 'week' as const }
  const every = Math.max(1, Math.round(c.every))
  const start = chore.anchorDate ?? chore.anchorWeek
  if (c.unit === 'week') {
    const w = weeksBetween(weekKey, mondayOf(start))
    return mod(w, every) === 0 ? [{ day: due, turn: w / every, key: weekKey }] : []
  }
  const out: Occ[] = []
  for (let i = 0; i < 7; i++) {
    const day = addDays(weekKey, i)
    if (c.unit === 'day') {
      const k = daysBetween(day, start)
      if (mod(k, every) === 0) out.push({ day, turn: k / every, key: day })
    } else {
      const d = utc(day)
      const m = monthNo(d) - monthNo(utc(start))
      const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
      const md = c.monthDay ?? 1
      const target = md <= 0 ? last : Math.min(md, last)
      if (mod(m, every) === 0 && d.getUTCDate() === target) out.push({ day, turn: m / every, key: weekKey })
    }
  }
  return out
}

type SwapRow = { choreId: string; weekKey: string; from: string; to: string; status: string }

/** Same rule as the app: rotate through the people who take part (not on a break), then apply accepted swaps */
function assignee(chore: Chore, home: Set<string>, occ: Occ, swaps: SwapRow[]) {
  const order = chore.rotation.filter((id) => home.has(id))
  if (!order.length) return undefined
  let who = order[mod(occ.turn, order.length)]
  const swap = swaps.find((s) => s.choreId === chore.id && s.weekKey === occ.key && s.status === 'accepted' && s.from === who)
  if (swap) who = swap.to
  return who
}

async function daily() {
  const { weekKey, day } = berlinToday()
  const { data: apts } = await db.from('apartments').select('id')
  let sent = 0
  for (const { id: flat } of apts ?? []) {
    const [members, items, extras] = await Promise.all([
      db.from('apartment_members').select('user_id, away').eq('apartment_id', flat),
      db.from('flat_items').select('col, data').eq('flat', flat),
      db.from('flat_extras').select('data').eq('flat', flat).eq('col', 'swaps'),
    ])
    const home = new Set((members.data ?? []).filter((m) => !m.away).map((m) => m.user_id))
    const rows = items.data ?? []
    const chores = rows.filter((r) => r.col === 'chores').map((r) => r.data as Chore)
    const done = new Set(rows.filter((r) => r.col === 'completions').map((r) => r.data.id as string))
    const swaps = (extras.data ?? []).map((r) => r.data as SwapRow)
    const due = new Map<string, string[]>()
    const add = (who: string | undefined, title: string) => who && due.set(who, [...(due.get(who) ?? []), title])
    for (const c of chores) {
      for (const o of occurrences(c, weekKey)) {
        if (o.day !== day || done.has(`${c.id}_${o.key}`)) continue
        add(assignee(c, home, o, swaps), c.title)
      }
    }
    for (const r of rows) if (r.col === 'tasks' && r.data.date === day && !r.data.done) add(r.data.assignee, r.data.title)
    if (!due.size) continue
    const prefs = await prefsFor(flat, [...due.keys()])
    for (const [who, titles] of due) {
      const p = prefs(who)
      if (!p.master || !p.chores) continue
      sent += await send(who, {
        title: titles.length === 1 ? `${titles[0]} is yours today` : `${titles.length} jobs are yours today`,
        body: titles.length === 1 ? 'Tick it off in Rota when it’s done.' : titles.join(' · '),
        tag: `chores-${day}`,
      })
    }
  }
  return sent
}

async function joinRequest(id: string) {
  const { data: req } = await db.from('join_requests').select('apartment_id, status, user:users(display_name)').eq('id', id).maybeSingle()
  if (!req || req.status !== 'pending') return 0
  const [{ data: apt }, { data: admins }] = await Promise.all([
    db.from('apartments').select('admin_id, name').eq('id', req.apartment_id).single(),
    db.from('apartment_members').select('user_id').eq('apartment_id', req.apartment_id).eq('role', 'admin'),
  ])
  const ids = [...new Set([apt?.admin_id, ...(admins ?? []).map((a) => a.user_id)].filter(Boolean) as string[])]
  const prefs = await prefsFor(req.apartment_id, ids)
  const name = (req.user as unknown as { display_name?: string })?.display_name ?? 'Someone'
  let sent = 0
  for (const who of ids) {
    const p = prefs(who)
    if (p.master && p.joins) sent += await send(who, { title: `${name} wants to join`, body: `Accept or decline in ${apt?.name ?? 'your flat'}.`, tag: `join-${id}`, url: '/?tab=house' })
  }
  return sent
}

async function swap(flat: string, id: string) {
  const { data: row } = await db.from('flat_extras').select('data').eq('flat', flat).eq('col', 'swaps').eq('id', id).maybeSingle()
  if (!row) return 0
  const s = row.data as { from: string; to: string; status: string; choreTitle: string }
  const { data: people } = await db.from('users').select('id, display_name').in('id', [s.from, s.to])
  const name = (uid: string) => people?.find((p) => p.id === uid)?.display_name ?? 'A flatmate'
  const target = s.status === 'pending' ? s.to : s.from
  const p = (await prefsFor(flat, [target]))(target)
  if (!p.master || !p.swaps) return 0
  const msg: Msg =
    s.status === 'pending'
      ? { title: `${name(s.from)} asks you to take ${s.choreTitle}`, body: 'Just this week. Open Rota to accept or decline.', tag: `swap-${id}` }
      : s.status === 'accepted'
        ? { title: `${name(s.to)} took ${s.choreTitle}`, body: 'It’s off your list this week.', tag: `swap-${id}` }
        : { title: `${name(s.to)} can’t take ${s.choreTitle}`, body: 'It stays with you this week.', tag: `swap-${id}` }
  return send(target, msg)
}

// ── Helpers for the flat-wide notifications ──────────────────────────────
async function membersOf(flat: string) {
  const { data } = await db.from('apartment_members').select('user_id, away, user:users(display_name)').eq('apartment_id', flat)
  return (data ?? []).map((m) => ({ id: m.user_id as string, away: !!m.away, name: (m.user as unknown as { display_name?: string })?.display_name ?? 'A flatmate' }))
}
const nameIn = (people: Array<{ id: string; name: string }>, id: string) => people.find((p) => p.id === id)?.name ?? 'A flatmate'

/** Send one message to several people, if they want this kind */
async function tell(flat: string, ids: string[], kind: Kind, msg: Msg) {
  const targets = [...new Set(ids)]
  if (!targets.length) return 0
  const prefs = await prefsFor(flat, targets)
  let sent = 0
  for (const who of targets) {
    const p = prefs(who)
    if (p.master && p[kind] !== false) sent += await send(who, msg)
  }
  return sent
}

async function extra(flat: string, col: string, id: string) {
  const { data } = await db.from('flat_extras').select('data').eq('flat', flat).eq('col', col).eq('id', id).maybeSingle()
  return data?.data as Record<string, any> | undefined
}
async function item(flat: string, col: string, id: string) {
  const { data } = await db.from('flat_items').select('data').eq('flat', flat).eq('col', col).eq('id', id).maybeSingle()
  return data?.data as Record<string, any> | undefined
}
const euro = (cents: number) => (cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })

/** The reaction's target is a feed event: a ticked chore or task, a swap, a purchase or an expense */
async function reaction(flat: string, id: string) {
  const r = await extra(flat, 'reactions', id)
  if (!r) return 0
  const t = r.targetId as string
  let author: string | undefined
  let what = 'what you did'
  const c = await item(flat, 'completions', t)
  if (c) {
    author = c.doneBy
    what = (await item(flat, 'chores', c.choreId))?.title ?? 'your chore'
  } else {
    const task = await item(flat, 'tasks', t)
    if (task) [author, what] = [task.doneBy, task.title]
    else {
      const sw = await extra(flat, 'swaps', t)
      const sh = sw ? undefined : await extra(flat, 'shopping', t)
      const ex = sw || sh ? undefined : await extra(flat, 'expenses', t)
      if (sw) [author, what] = [sw.to, `taking ${sw.choreTitle}`]
      else if (sh) [author, what] = [sh.doneBy, `buying ${sh.label}`]
      else if (ex) [author, what] = [ex.paidBy, ex.title]
    }
  }
  if (!author || author === r.userId) return 0
  const people = await membersOf(flat)
  return tell(flat, [author], 'reactions', { title: `${nameIn(people, r.userId)} reacted ${r.emoji}`, body: `To ${what}.`, tag: `react-${t}`, url: '/?tab=together' })
}

async function shopping(flat: string, id: string) {
  const s = await extra(flat, 'shopping', id)
  if (!s || s.done) return 0
  const people = await membersOf(flat)
  const others = people.filter((p) => p.id !== s.addedBy).map((p) => p.id)
  return tell(flat, others, 'shopping', { title: `${nameIn(people, s.addedBy)} added ${s.label}`, body: 'It’s on the shopping list.', tag: `shopping-${flat}`, url: '/?tab=together' })
}

async function expense(flat: string, id: string) {
  const e = await extra(flat, 'expenses', id)
  if (!e) return 0
  const people = await membersOf(flat)
  const payer = nameIn(people, e.paidBy)
  if (e.kind === 'settle') {
    const to = (e.split as string[])[0]
    if (!to || to === e.paidBy) return 0
    return tell(flat, [to], 'money', { title: `${payer} paid you back ${euro(e.amount)}`, body: 'Your balance in Rota is updated.', tag: `money-${id}`, url: '/?tab=together' })
  }
  const others = (e.split as string[]).filter((u) => u !== e.paidBy)
  const share = euro(Math.round(e.amount / Math.max(1, (e.split as string[]).length)))
  return tell(flat, others, 'money', { title: `${payer} paid ${euro(e.amount)} for ${e.title}`, body: `Your share is ${share}.`, tag: `money-${id}`, url: '/?tab=together' })
}

async function memberJoined(flat: string, user: string) {
  const people = await membersOf(flat)
  if (!people.some((p) => p.id === user)) return 0
  const { data: apt } = await db.from('apartments').select('name').eq('id', flat).maybeSingle()
  const others = people.filter((p) => p.id !== user).map((p) => p.id)
  return tell(flat, others, 'members', { title: `${nameIn(people, user)} joined ${apt?.name ?? 'the house'}`, body: 'They’re in the chore rotation from this week.', tag: `member-${user}`, url: '/?tab=house' })
}

/** Only when every job that is the person's this week is ticked */
async function finished(flat: string, user: string, week: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return 0
  const [people, items, extras] = await Promise.all([
    membersOf(flat),
    db.from('flat_items').select('col, data').eq('flat', flat).in('col', ['chores', 'completions', 'tasks']),
    db.from('flat_extras').select('data').eq('flat', flat).eq('col', 'swaps'),
  ])
  if (!people.some((p) => p.id === user)) return 0
  const home = new Set(people.filter((p) => !p.away).map((p) => p.id))
  const rows = items.data ?? []
  const swaps = (extras.data ?? []).map((r) => r.data as SwapRow)
  const done = new Set(rows.filter((r) => r.col === 'completions').map((r) => r.data.id as string))
  const weekEnd = addDays(week, 6)
  let mine = 0
  for (const r of rows) {
    if (r.col === 'chores') {
      const c = r.data as Chore & { createdAt?: number }
      if (c.createdAt && new Date(c.createdAt).toISOString().slice(0, 10) > weekEnd) continue
      for (const o of occurrences(c, week)) {
        if (assignee(c, home, o, swaps) !== user) continue
        mine++
        if (!done.has(`${c.id}_${o.key}`)) return 0
      }
    } else if (r.col === 'tasks' && r.data.assignee === user && r.data.date >= week && r.data.date <= weekEnd) {
      mine++
      if (!r.data.done) return 0
    }
  }
  if (!mine) return 0
  const others = people.filter((p) => p.id !== user).map((p) => p.id)
  return tell(flat, others, 'finished', { title: `${nameIn(people, user)} finished their jobs 🎉`, body: `All ${mine} done this week. Send a reaction?`, tag: `done-${user}-${week}`, url: '/?tab=together' })
}

/** A new group chat message goes to everyone else in the flat. Only fresh messages, so a replayed call can't spam. */
async function chat(flat: string, id: string) {
  const { data: m } = await db.from('flat_messages').select('*').eq('flat', flat).eq('id', id).maybeSingle()
  if (!m || Date.now() - Date.parse(m.created_at) > 2 * 60 * 1000) return 0
  const [people, { data: apt }] = await Promise.all([membersOf(flat), db.from('apartments').select('name').eq('id', flat).maybeSingle()])
  if (!m.author || !people.some((p) => p.id === m.author)) return 0
  const others = people.filter((p) => p.id !== m.author).map((p) => p.id)
  const words = (m.body as string).replace(/\s+/g, ' ').trim()
  // Photos (chat-photos.sql) show as "📷 Photo", or the caption with a camera in front
  const text = m.photo ? (words ? `📷 ${words}` : '📷 Photo') : words
  return tell(flat, others, 'chat', {
    title: `${nameIn(people, m.author)} · ${apt?.name ?? 'Flat chat'}`,
    body: text.length > 140 ? `${text.slice(0, 139)}…` : text,
    // One per message, so each one buzzes (a reused tag would replace the last one silently)
    tag: `chat-${id}`,
    url: '/?tab=chat',
  })
}

// ── Who is calling ───────────────────────────────────────────────────────
/** The Rota account behind the phone's session token, or null (signed out / not a phone) */
async function caller(req: Request): Promise<string | null> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  const { data } = await db.auth.getUser(token)
  if (!data.user) return null
  const { data: s } = await db.from('sessions').select('user_id').eq('auth_uid', data.user.id).maybeSingle()
  return (s?.user_id as string | undefined) ?? null
}
async function isMember(flat: string, user: string) {
  const { data } = await db.from('apartment_members').select('user_id').eq('apartment_id', flat).eq('user_id', user).maybeSingle()
  return !!data
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const s = await loadSecrets()
    const body = await req.json().catch(() => ({}))
    let sent = 0
    if (body.kind === 'daily') {
      if (req.headers.get('x-rota-cron') !== s.cron_key) return new Response('forbidden', { status: 403, headers: cors })
      sent = await daily()
    } else {
      // Everything else comes from the app: only a signed-in flatmate can ask for it, and only
      // for their own flat (or their own join request), so outsiders can't trigger notifications
      const me = await caller(req)
      if (!me) return new Response('forbidden', { status: 403, headers: cors })
      if (body.kind === 'join_request' && typeof body.id === 'string') {
        const { data: r } = await db.from('join_requests').select('user_id').eq('id', body.id).maybeSingle()
        if (r?.user_id !== me) return new Response('forbidden', { status: 403, headers: cors })
      } else if (typeof body.flat !== 'string') return new Response('bad request', { status: 400, headers: cors })
      else if (!(await isMember(body.flat, me))) return new Response('forbidden', { status: 403, headers: cors })
      // Only I can say that I finished my week
      if (body.kind === 'finished' && body.user !== me) return new Response('forbidden', { status: 403, headers: cors })
    }
    if (body.kind === 'daily') {
      /* sent above */
    } else if (body.kind === 'join_request' && typeof body.id === 'string') sent = await joinRequest(body.id)
    else if (body.kind === 'swap' && typeof body.id === 'string') sent = await swap(body.flat, body.id)
    else if (body.kind === 'reaction' && typeof body.id === 'string') sent = await reaction(body.flat, body.id)
    else if (body.kind === 'shopping' && typeof body.id === 'string') sent = await shopping(body.flat, body.id)
    else if (body.kind === 'expense' && typeof body.id === 'string') sent = await expense(body.flat, body.id)
    else if (body.kind === 'chat' && typeof body.id === 'string') sent = await chat(body.flat, body.id)
    else if (body.kind === 'member_joined' && typeof body.user === 'string') sent = await memberJoined(body.flat, body.user)
    else if (body.kind === 'finished' && typeof body.user === 'string' && typeof body.week === 'string') sent = await finished(body.flat, body.user, body.week)
    else return new Response('bad request', { status: 400, headers: cors })
    return Response.json({ sent }, { headers: cors })
  } catch (e) {
    console.error(e)
    return new Response('error', { status: 500, headers: cors })
  }
})
