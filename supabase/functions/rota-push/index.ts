// Rota push sender (Supabase Edge Function, free tier).
// POST {"kind":"daily"}                         from the daily cron job (needs x-rota-cron)
// POST {"kind":"join_request","id":"<uuid>"}    after someone asks to join an apartment
// POST {"kind":"swap","flat":"ABC123","id":"…"} after a swap is asked for or answered
// It looks everything up itself, so callers can't choose who gets what text.
import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

type Prefs = { master: boolean; chores: boolean; swaps: boolean; joins: boolean }
const DEFAULT_PREFS: Prefs = { master: true, chores: true, swaps: true, joins: true }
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
const weeksBetween = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / (7 * 86400000))

type Chore = { id: string; title: string; dueWeekday: number; rotation: string[]; anchorWeek: string }

/** Same rule as the app: rotate through the people who are home, then apply accepted swaps */
function assignee(chore: Chore, home: Set<string>, weekKey: string, swaps: Array<{ choreId: string; weekKey: string; from: string; to: string; status: string }>) {
  const order = chore.rotation.filter((id) => home.has(id))
  if (!order.length) return undefined
  const n = weeksBetween(weekKey, chore.anchorWeek)
  let who = order[((n % order.length) + order.length) % order.length]
  const swap = swaps.find((s) => s.choreId === chore.id && s.weekKey === weekKey && s.status === 'accepted' && s.from === who)
  if (swap) who = swap.to
  return who
}

async function daily() {
  const { weekday, weekKey, day } = berlinToday()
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
    const swaps = (extras.data ?? []).map((r) => r.data)
    const due = new Map<string, string[]>()
    const add = (who: string | undefined, title: string) => who && due.set(who, [...(due.get(who) ?? []), title])
    for (const c of chores) {
      if (c.dueWeekday !== weekday || done.has(`${c.id}_${weekKey}`)) continue
      add(assignee(c, home, weekKey, swaps), c.title)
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const s = await loadSecrets()
    const body = await req.json().catch(() => ({}))
    let sent = 0
    if (body.kind === 'daily') {
      if (req.headers.get('x-rota-cron') !== s.cron_key) return new Response('forbidden', { status: 403, headers: cors })
      sent = await daily()
    } else if (body.kind === 'join_request' && typeof body.id === 'string') sent = await joinRequest(body.id)
    else if (body.kind === 'swap' && typeof body.flat === 'string' && typeof body.id === 'string') sent = await swap(body.flat, body.id)
    else return new Response('bad request', { status: 400, headers: cors })
    return Response.json({ sent }, { headers: cors })
  } catch (e) {
    console.error(e)
    return new Response('error', { status: 500, headers: cors })
  }
})
