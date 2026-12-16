import type { D1LikeDatabase } from './d1-spike.ts'

async function tokenDigest(token: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Configure capacity and issue an opaque invitation. Only the owner can do so. */
export async function issueInvitation(db: D1LikeDatabase, actorId: string, input: {
  householdId: string; token: string; expiresAt: number; memberLimit: number
}, now: number): Promise<'ok' | 'unavailable'> {
  if (!/^[0-9a-f]{64}$/.test(input.token) || !Number.isInteger(input.expiresAt) ||
      input.expiresAt < now + 60 || input.expiresAt > now + 366 * 86400 ||
      !Number.isInteger(input.memberLimit) || input.memberLimit < 2 || input.memberLimit > 1000) return 'unavailable'
  const digest = await tokenDigest(input.token)
  const previous = await db.prepare(`SELECT i.id FROM household_invites i JOIN households h ON h.id = i.household_id
    JOIN household_memberships m ON m.id = h.owner_membership_id
    JOIN app_users u ON u.id = m.user_id AND u.state = 'active'
    WHERE i.digest = ? AND i.household_id = ? AND i.created_by = ? AND i.expires_at = ? AND i.revoked_at IS NULL
      AND h.member_limit = ? AND h.state = 'active' AND m.user_id = ? AND m.ended_at IS NULL AND m.role = 'owner'`)
    .bind(digest, input.householdId, actorId, input.expiresAt, input.memberLimit, actorId).first<{ id: string }>()
  if (previous) return 'ok'
  const id = `invite_${crypto.randomUUID()}`
  try {
    await db.batch([
      db.prepare(`INSERT INTO household_invites (id, household_id, kind, digest, generation, created_by, created_at, expires_at)
        SELECT ?, h.id, 'link', ?, 1, ?, ?, ? FROM households h
        JOIN household_memberships m ON m.id = h.owner_membership_id AND m.household_id = h.id
        JOIN app_users u ON u.id = m.user_id AND u.state = 'active'
        WHERE h.id = ? AND h.state = 'active' AND m.user_id = ? AND m.role = 'owner' AND m.ended_at IS NULL
          AND (SELECT count(*) FROM household_memberships cm WHERE cm.household_id = h.id AND cm.ended_at IS NULL) <= ?`)
        .bind(id, digest, actorId, now, input.expiresAt, input.householdId, actorId, input.memberLimit),
      db.prepare(`UPDATE households SET member_limit = ?, version = version + 1 WHERE id = ?
        AND EXISTS (SELECT 1 FROM household_invites WHERE id = ? AND household_id = households.id)`)
        .bind(input.memberLimit, input.householdId, id)
    ])
  } catch {
    return 'unavailable'
  }
  return await db.prepare('SELECT 1 AS hit FROM household_invites WHERE id = ?').bind(id).first() ? 'ok' : 'unavailable'
}

/** A credential creates a pending request, never membership. */
export async function requestAdmission(db: D1LikeDatabase, actorId: string, token: string, now: number): Promise<'pending' | 'unavailable'> {
  if (!/^[0-9a-f]{64}$/.test(token)) return 'unavailable'
  const digest = await tokenDigest(token)
  const id = `request_${crypto.randomUUID()}`
  try {
    await db.prepare(`INSERT INTO household_join_requests (id, household_id, invite_id, applicant_id, created_at)
      SELECT ?, i.household_id, i.id, ?, ? FROM household_invites i
      JOIN households h ON h.id = i.household_id AND h.state = 'active'
      JOIN app_users u ON u.id = ? AND u.state = 'active'
      WHERE i.digest = ? AND i.revoked_at IS NULL AND i.expires_at > ?
        AND NOT EXISTS (SELECT 1 FROM household_applicant_blocks b WHERE b.household_id = h.id AND b.user_id = u.id)
        AND NOT EXISTS (SELECT 1 FROM household_memberships m WHERE m.household_id = h.id AND m.user_id = u.id AND m.ended_at IS NULL)
      ON CONFLICT DO NOTHING`)
      .bind(id, actorId, now, actorId, digest, now).run()
  } catch {
    return 'unavailable'
  }
  const pending = await db.prepare(`SELECT 1 AS hit FROM household_join_requests r JOIN household_invites i ON i.id = r.invite_id
    JOIN households h ON h.id = r.household_id AND h.state = 'active'
    WHERE i.digest = ? AND i.revoked_at IS NULL AND i.expires_at > ? AND r.applicant_id = ? AND r.state = 'pending'
      AND NOT EXISTS (SELECT 1 FROM household_applicant_blocks b WHERE b.household_id = r.household_id AND b.user_id = r.applicant_id)`)
    .bind(digest, now, actorId).first()
  return pending ? 'pending' : 'unavailable'
}

export type CreateHouseholdResult =
  | { status: 'ok'; householdId: string; name: string; timeZone: string }
  | { status: 'invalid' | 'conflict' | 'forbidden' }

/** Validate an IANA time zone identifier. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone }).format(0)
    return true
  } catch {
    return false
  }
}

/** Create the owner and household in the same D1 batch, with safe replay. */
export async function createHousehold(
  db: D1LikeDatabase,
  actorId: string,
  key: string,
  input: { name: unknown; timeZone: unknown },
  now: number
): Promise<CreateHouseholdResult> {
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(key) || typeof input.name !== 'string' ||
      typeof input.timeZone !== 'string') return { status: 'invalid' }
  const name = input.name.trim()
  const timeZone = input.timeZone.trim()
  if (!name || name.length > 100 || !timeZone || timeZone.length > 100) return { status: 'invalid' }
  if (!isValidTimeZone(timeZone)) return { status: 'invalid' }
  const digestBytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([name, timeZone])))
  const digest = Array.from(new Uint8Array(digestBytes), (b) => b.toString(16).padStart(2, '0')).join('')
  const active = await db.prepare("SELECT 1 AS hit FROM app_users WHERE id = ? AND state = 'active'")
    .bind(actorId).first<{ hit: number }>()
  if (!active) return { status: 'forbidden' }
  const replay = async (): Promise<CreateHouseholdResult | null> => {
    const row = await db.prepare("SELECT digest, response_json FROM idempotency_keys WHERE actor_id = ? AND scope = 'personal' AND operation = 'household.create' AND key = ?")
      .bind(actorId, key).first<{ digest: string; response_json: string }>()
    if (!row) return null
    if (row.digest !== digest) return { status: 'conflict' }
    const result = JSON.parse(row.response_json) as { householdId: string; name: string; timeZone: string }
    const membership = await db.prepare("SELECT 1 AS hit FROM household_memberships m JOIN households h ON h.id = m.household_id WHERE m.household_id = ? AND m.user_id = ? AND m.ended_at IS NULL AND h.state = 'active'")
      .bind(result.householdId, actorId).first<{ hit: number }>()
    return membership ? { status: 'ok', ...result } : { status: 'forbidden' }
  }
  const previous = await replay()
  if (previous) return previous
  const householdId = `house_${crypto.randomUUID()}`
  const membershipId = `member_${crypto.randomUUID()}`
  const result = { householdId, name, timeZone }
  try {
    await db.batch([
      db.prepare("INSERT INTO idempotency_keys (actor_id, scope, operation, key, digest, status, response_json, created_at) SELECT id, 'personal', 'household.create', ?, ?, 200, ?, ? FROM app_users WHERE id = ? AND state = 'active'")
        .bind(key, digest, JSON.stringify(result), now, actorId),
      db.prepare("INSERT INTO households (id, name, time_zone, owner_membership_id, created_at) SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM idempotency_keys WHERE actor_id = ? AND scope = 'personal' AND operation = 'household.create' AND key = ? AND response_json = ?)")
        .bind(householdId, name, timeZone, membershipId, now, actorId, key, JSON.stringify(result)),
      db.prepare("INSERT INTO household_memberships (id, household_id, user_id, role, joined_at) SELECT ?, ?, ?, 'owner', ? WHERE EXISTS (SELECT 1 FROM households WHERE id = ?)")
        .bind(membershipId, householdId, actorId, now, householdId)
    ])
  } catch (error) {
    const raced = await replay()
    if (raced) return raced
    throw error
  }
  // The marker is conditional on an active account; never report an unguarded write.
  return (await replay()) ?? { status: 'forbidden' }
}

/** Approve only a still-eligible request using current reviewer authority. */
export async function approveJoinRequest(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  requestId: string,
  now: number
): Promise<'approved' | 'unavailable'> {
  const membershipId = `member_${crypto.randomUUID()}`
  await db.batch([
    db.prepare(`INSERT INTO household_memberships (id, household_id, user_id, role, joined_at)
      SELECT ?, r.household_id, r.applicant_id, 'member', ?
      FROM household_join_requests r
      JOIN households h ON h.id = r.household_id AND h.state = 'active'
      JOIN household_invites i ON i.id = r.invite_id AND i.household_id = r.household_id
      JOIN app_users applicant ON applicant.id = r.applicant_id AND applicant.state = 'active'
      JOIN app_users reviewer ON reviewer.id = ? AND reviewer.state = 'active'
      WHERE r.id = ? AND r.household_id = ? AND r.state = 'pending'
        AND h.member_limit IS NOT NULL
        AND (SELECT count(*) FROM household_memberships capacity WHERE capacity.household_id = h.id AND capacity.ended_at IS NULL) < h.member_limit
        AND r.applicant_id <> reviewer.id
        AND i.revoked_at IS NULL AND (i.expires_at IS NULL OR i.expires_at > ?)
        AND EXISTS (SELECT 1 FROM household_memberships m WHERE m.household_id = r.household_id
          AND m.user_id = reviewer.id AND m.ended_at IS NULL AND m.role IN ('owner', 'admin'))
        AND NOT EXISTS (SELECT 1 FROM household_applicant_blocks b WHERE b.household_id = r.household_id AND b.user_id = r.applicant_id)
        AND NOT EXISTS (SELECT 1 FROM household_memberships m WHERE m.household_id = r.household_id AND m.user_id = r.applicant_id AND m.ended_at IS NULL)`)
      .bind(membershipId, now, actorId, requestId, householdId, now),
    db.prepare(`UPDATE household_join_requests SET state = 'approved', resolved_at = ?, version = version + 1
      WHERE id = ? AND household_id = ? AND state = 'pending'
        AND EXISTS (SELECT 1 FROM household_memberships WHERE id = ?)`)
      .bind(now, requestId, householdId, membershipId)
  ])
  const member = await db.prepare('SELECT 1 AS hit FROM household_memberships WHERE id = ?')
    .bind(membershipId).first<{ hit: number }>()
  return member ? 'approved' : 'unavailable'
}
