import type { D1LikeDatabase } from './d1-spike.ts'
import { addDays, computeWeekStats, mondayOfWeek, todayInZone } from './scheduling.ts'
import { getActiveMemberContext } from './work.ts'

const ALLOWED_EMOJIS = new Set(['👍', '❤️', '🎉', '👏', '✨', '🙌'])

/** Return household activity feed, reactions, weekly score, and caller streak (P4). */
export async function getTogetherFeed(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  nowSeconds: number
): Promise<{ status: 'ok'; data: Record<string, unknown> } | { status: 'forbidden' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'forbidden' }

  const today = todayInZone(nowSeconds, ctx.timeZone)
  const weekStart = mondayOfWeek(today)
  const weekEnd = addDays(weekStart, 6)

  const { results: weekJobs } = await db
    .prepare("SELECT status FROM jobs WHERE household_id = ? AND status <> 'cancelled' AND due_local >= ? AND due_local <= ?")
    .bind(householdId, weekStart, weekEnd)
    .all<{ status: string }>()
  const score = computeWeekStats(weekJobs)

  // Compute caller streak over recent closed weeks (consecutive completed weeks without missed obligations).
  let streakWeeks = 0
  for (let w = 1; w <= 12; w++) {
    const start = addDays(weekStart, -7 * w)
    const end = addDays(start, 6)
    const { results: myJobs } = await db
      .prepare(
        `SELECT status FROM jobs
         WHERE household_id = ? AND effective_user_id = ? AND status <> 'cancelled' AND due_local >= ? AND due_local <= ?`
      )
      .bind(householdId, actorId, start, end)
      .all<{ status: string }>()
    if (myJobs.length === 0) continue // paused week
    if (myJobs.every((j) => j.status === 'completed')) streakWeeks++
    else break
  }

  const { results: events } = await db
    .prepare(
      `SELECT id, event_type AS eventType, actor_user_id AS actorUserId, summary, source_id AS sourceId, created_at AS createdAt
       FROM activity_events
       WHERE household_id = ?
       ORDER BY created_at DESC, id DESC LIMIT 50`
    )
    .bind(householdId)
    .all<Record<string, unknown>>()

  const { results: reactionRows } = await db
    .prepare(
      `SELECT event_id AS eventId, user_id AS userId, emoji
       FROM activity_reactions WHERE household_id = ? LIMIT 1000`
    )
    .bind(householdId)
    .all<{ eventId: string; userId: string; emoji: string }>()

  const reactionMap = new Map<string, Map<string, { count: number; mine: boolean }>>()
  for (const r of reactionRows) {
    let byEmoji = reactionMap.get(r.eventId)
    if (!byEmoji) {
      byEmoji = new Map()
      reactionMap.set(r.eventId, byEmoji)
    }
    const cur = byEmoji.get(r.emoji) ?? { count: 0, mine: false }
    cur.count++
    if (r.userId === actorId) cur.mine = true
    byEmoji.set(r.emoji, cur)
  }

  const enrichedEvents = events.map((ev) => {
    const byEmoji = reactionMap.get(String(ev.id))
    const reactions = byEmoji
      ? Array.from(byEmoji.entries()).map(([emoji, info]) => ({ emoji, count: info.count, mine: info.mine }))
      : []
    return { ...ev, reactions }
  })

  return {
    status: 'ok',
    data: {
      houseDone: score.done,
      houseTotal: score.total,
      scorePercent: score.percent,
      scoreLabel: score.label,
      streakWeeks,
      events: enrichedEvents
    }
  }
}

export async function toggleReaction(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  eventId: string,
  emoji: string,
  nowSeconds: number
): Promise<'ok' | 'unavailable'> {
  if (!ALLOWED_EMOJIS.has(emoji)) return 'unavailable'
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return 'unavailable'
  const ev = await db
    .prepare('SELECT 1 AS hit FROM activity_events WHERE id = ? AND household_id = ?')
    .bind(eventId, householdId)
    .first()
  if (!ev) return 'unavailable'

  const existing = await db
    .prepare('SELECT 1 AS hit FROM activity_reactions WHERE event_id = ? AND user_id = ? AND emoji = ?')
    .bind(eventId, actorId, emoji)
    .first()
  if (existing) {
    await db
      .prepare('DELETE FROM activity_reactions WHERE event_id = ? AND user_id = ? AND emoji = ?')
      .bind(eventId, actorId, emoji)
      .run()
  } else {
    await db
      .prepare('INSERT INTO activity_reactions (event_id, household_id, user_id, emoji, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(eventId, householdId, actorId, emoji, nowSeconds)
      .run()
  }
  return 'ok'
}

export async function listShoppingItems(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string
): Promise<{ status: 'ok'; items: Array<Record<string, unknown>> } | { status: 'forbidden' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'forbidden' }
  const { results } = await db
    .prepare(
      `SELECT id, label, added_by AS addedBy, bought_by AS boughtBy, bought_at AS boughtAt, version, created_at AS createdAt
       FROM shopping_items
       WHERE household_id = ? AND cleared_at IS NULL
       ORDER BY (bought_at IS NOT NULL) ASC, created_at DESC, id DESC LIMIT 200`
    )
    .bind(householdId)
    .all<Record<string, unknown>>()
  return { status: 'ok', items: results }
}

export async function addShoppingItem(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  labelRaw: string,
  nowSeconds: number
): Promise<{ status: 'ok'; itemId: string } | { status: 'invalid' | 'forbidden' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'forbidden' }
  const label = labelRaw.trim()
  if (!label || label.length > 120) return { status: 'invalid' }
  const itemId = `shop_${crypto.randomUUID()}`
  await db
    .prepare('INSERT INTO shopping_items (id, household_id, label, added_by, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(itemId, householdId, label, actorId, nowSeconds)
    .run()
  return { status: 'ok', itemId }
}

export async function buyShoppingItem(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  itemId: string,
  nowSeconds: number
): Promise<'bought' | 'conflict' | 'unavailable'> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return 'unavailable'
  const res = await db
    .prepare(
      `UPDATE shopping_items
       SET bought_by = ?, bought_at = ?, version = version + 1
       WHERE id = ? AND household_id = ? AND cleared_at IS NULL AND bought_by IS NULL`
    )
    .bind(actorId, nowSeconds, itemId, householdId)
    .run()
  if ((res.meta.changes ?? 0) === 0) return 'conflict'
  const row = await db.prepare('SELECT label FROM shopping_items WHERE id = ?').bind(itemId).first<{ label: string }>()
  if (row) {
    await db
      .prepare(
        `INSERT INTO activity_events (id, household_id, event_type, actor_user_id, summary, source_id, created_at)
         VALUES (?, ?, 'shopping.bought', ?, ?, ?, ?) ON CONFLICT DO NOTHING`
      )
      .bind(`evt_${crypto.randomUUID()}`, householdId, actorId, `Bought: ${row.label}`, itemId, nowSeconds)
      .run()
  }
  return 'bought'
}

export async function clearPurchasedShopping(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  itemIds: string[],
  nowSeconds: number
): Promise<{ status: 'ok'; clearedCount: number } | { status: 'forbidden' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'forbidden' }
  const cleanIds = itemIds.filter((id) => typeof id === 'string' && id.length > 0).slice(0, 200)
  if (cleanIds.length === 0) return { status: 'ok', clearedCount: 0 }

  let clearedCount = 0
  for (const id of cleanIds) {
    const res = await db
      .prepare(
        `UPDATE shopping_items SET cleared_at = ?, version = version + 1
         WHERE id = ? AND household_id = ? AND bought_by IS NOT NULL AND cleared_at IS NULL`
      )
      .bind(nowSeconds, id, householdId)
      .run()
    clearedCount += res.meta.changes ?? 0
  }
  return { status: 'ok', clearedCount }
}

/** Return flat info items without ever exposing Wi-Fi secrets in list payloads (T07–T09). */
export async function listFlatInfo(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string
): Promise<{ status: 'ok'; items: Array<Record<string, unknown>> } | { status: 'forbidden' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'forbidden' }
  const { results } = await db
    .prepare(
      `SELECT id, kind, title, body, phone, email, wifi_ssid AS wifiSsid,
              (length(wifi_secret) > 0) AS hasSecret, version, updated_by AS updatedBy, updated_at AS updatedAt
       FROM flat_info_items
       WHERE household_id = ?
       ORDER BY kind ASC, updated_at DESC, id DESC LIMIT 100`
    )
    .bind(householdId)
    .all<Record<string, unknown>>()
  return {
    status: 'ok',
    items: results.map((r) => ({ ...r, hasSecret: Boolean(r.hasSecret) }))
  }
}

export async function saveFlatInfo(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  input: Record<string, unknown>,
  nowSeconds: number
): Promise<{ status: 'ok'; itemId: string } | { status: 'invalid' | 'conflict' | 'forbidden' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'forbidden' }
  const kind = input.kind
  if (kind !== 'wifi' && kind !== 'contact' && kind !== 'note') return { status: 'invalid' }
  const title = typeof input.title === 'string' ? input.title.trim() : ''
  if (!title || title.length > 120) return { status: 'invalid' }
  const body = typeof input.body === 'string' ? input.body.trim().slice(0, 1000) : ''
  const phone = typeof input.phone === 'string' ? input.phone.trim().slice(0, 60) : ''
  const email = typeof input.email === 'string' ? input.email.trim().slice(0, 120) : ''
  const wifiSsid = typeof input.wifiSsid === 'string' ? input.wifiSsid.trim().slice(0, 120) : ''
  const wifiSecret = typeof input.wifiSecret === 'string' ? input.wifiSecret.slice(0, 200) : null

  const itemId = typeof input.id === 'string' && input.id.trim() ? input.id.trim() : ''
  if (!itemId) {
    const newId = `info_${crypto.randomUUID()}`
    await db
      .prepare(
        `INSERT INTO flat_info_items (id, household_id, kind, title, body, phone, email, wifi_ssid, wifi_secret, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(newId, householdId, kind, title, body, phone, email, wifiSsid, wifiSecret ?? '', actorId, nowSeconds)
      .run()
    return { status: 'ok', itemId: newId }
  }

  const expectedVersion = typeof input.expectedVersion === 'number' ? input.expectedVersion : 0
  if (!Number.isInteger(expectedVersion) || expectedVersion < 1) return { status: 'invalid' }
  // Preserve unseen Wi-Fi secret if wifiSecret was omitted on an edit (T08).
  const res = wifiSecret !== null
    ? await db
        .prepare(
          `UPDATE flat_info_items
           SET kind = ?, title = ?, body = ?, phone = ?, email = ?, wifi_ssid = ?, wifi_secret = ?,
               version = version + 1, updated_by = ?, updated_at = ?
           WHERE id = ? AND household_id = ? AND version = ?`
        )
        .bind(kind, title, body, phone, email, wifiSsid, wifiSecret, actorId, nowSeconds, itemId, householdId, expectedVersion)
        .run()
    : await db
        .prepare(
          `UPDATE flat_info_items
           SET kind = ?, title = ?, body = ?, phone = ?, email = ?, wifi_ssid = ?,
               version = version + 1, updated_by = ?, updated_at = ?
           WHERE id = ? AND household_id = ? AND version = ?`
        )
        .bind(kind, title, body, phone, email, wifiSsid, actorId, nowSeconds, itemId, householdId, expectedVersion)
        .run()
  return (res.meta.changes ?? 0) > 0 ? { status: 'ok', itemId } : { status: 'conflict' }
}

export async function deleteFlatInfo(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  itemId: string
): Promise<'deleted' | 'unavailable'> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return 'unavailable'
  const res = await db
    .prepare('DELETE FROM flat_info_items WHERE id = ? AND household_id = ?')
    .bind(itemId, householdId)
    .run()
  return (res.meta.changes ?? 0) > 0 ? 'deleted' : 'unavailable'
}

export async function revealWifiSecret(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  itemId: string
): Promise<{ status: 'ok'; wifiSsid: string; wifiSecret: string } | { status: 'unavailable' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'unavailable' }
  const row = await db
    .prepare("SELECT wifi_ssid AS wifiSsid, wifi_secret AS wifiSecret FROM flat_info_items WHERE id = ? AND household_id = ? AND kind = 'wifi'")
    .bind(itemId, householdId)
    .first<{ wifiSsid: string; wifiSecret: string }>()
  if (!row) return { status: 'unavailable' }
  return { status: 'ok', wifiSsid: row.wifiSsid, wifiSecret: row.wifiSecret }
}
