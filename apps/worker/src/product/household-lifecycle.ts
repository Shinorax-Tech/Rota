import type { D1LikeDatabase } from './d1-spike.ts'
import { isValidTimeZone } from './households.ts'

const MARKER_EXISTS_SQL =
  'EXISTS (SELECT 1 FROM idempotency_keys WHERE actor_id = ? AND scope = ? AND operation = ? AND key = ?)'

async function hasCommandMarker(
  db: D1LikeDatabase,
  actorId: string,
  scope: string,
  operation: string,
  key: string
): Promise<boolean> {
  const row = await db
    .prepare('SELECT 1 AS hit FROM idempotency_keys WHERE actor_id = ? AND scope = ? AND operation = ? AND key = ?')
    .bind(actorId, scope, operation, key)
    .first<{ hit: number }>()
  return Boolean(row?.hit)
}

async function isActiveReviewer(db: D1LikeDatabase, actorId: string, householdId: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1 AS hit FROM household_memberships m
       JOIN households h ON h.id = m.household_id AND h.state = 'active'
       JOIN app_users u ON u.id = m.user_id AND u.state = 'active'
       WHERE m.household_id = ? AND m.user_id = ? AND m.ended_at IS NULL AND m.role IN ('owner', 'admin')`
    )
    .bind(householdId, actorId)
    .first<{ hit: number }>()
  return Boolean(row?.hit)
}

/** Reviewer declines a pending join request. */
export async function declineJoinRequest(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  requestId: string,
  now: number
): Promise<'declined' | 'unavailable'> {
  const result = await db
    .prepare(
      `UPDATE household_join_requests
       SET state = 'declined', resolved_at = ?, version = version + 1
       WHERE id = ? AND household_id = ? AND state = 'pending' AND applicant_id <> ?
         AND EXISTS (
           SELECT 1 FROM household_memberships m
           JOIN households h ON h.id = m.household_id AND h.state = 'active'
           JOIN app_users u ON u.id = m.user_id AND u.state = 'active'
           WHERE m.household_id = household_join_requests.household_id
             AND m.user_id = ? AND m.ended_at IS NULL AND m.role IN ('owner', 'admin')
         )`
    )
    .bind(now, requestId, householdId, actorId, actorId)
    .run()
  return (result.meta.changes ?? 0) > 0 ? 'declined' : 'unavailable'
}

/** Applicant reads own join request statuses without exposing household metadata. */
export async function listMyJoinRequests(
  db: D1LikeDatabase,
  actorId: string
): Promise<Array<{ id: string; householdId: string; state: string; createdAt: number; resolvedAt?: number }>> {
  const { results } = await db
    .prepare(
      `SELECT r.id, r.household_id AS householdId, r.state, r.created_at AS createdAt, r.resolved_at AS resolvedAt
       FROM household_join_requests r
       JOIN app_users u ON u.id = r.applicant_id AND u.state = 'active'
       WHERE r.applicant_id = ?
       ORDER BY r.created_at DESC, r.id DESC LIMIT 50`
    )
    .bind(actorId)
    .all<{ id: string; householdId: string; state: string; createdAt: number; resolvedAt: number | null }>()
  return results.map((row) => ({
    id: row.id,
    householdId: row.householdId,
    state: row.state,
    createdAt: row.createdAt,
    ...(row.resolvedAt !== null ? { resolvedAt: row.resolvedAt } : {})
  }))
}

/** Applicant cancels their own pending join request. */
export async function cancelMyJoinRequest(
  db: D1LikeDatabase,
  actorId: string,
  requestId: string,
  now: number
): Promise<'cancelled' | 'unavailable'> {
  const result = await db
    .prepare(
      `UPDATE household_join_requests
       SET state = 'cancelled', resolved_at = ?, version = version + 1
       WHERE id = ? AND applicant_id = ? AND state = 'pending'
         AND EXISTS (SELECT 1 FROM app_users WHERE id = ? AND state = 'active')`
    )
    .bind(now, requestId, actorId, actorId)
    .run()
  return (result.meta.changes ?? 0) > 0 ? 'cancelled' : 'unavailable'
}

/** Reviewer lists active (non-revoked, non-expired) invitations without exposing token digests. */
export async function listInvitations(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  now: number
): Promise<{ status: 'ok'; invitations: Array<{ id: string; kind: string; createdAt: number; expiresAt?: number }> } | { status: 'forbidden' }> {
  if (!(await isActiveReviewer(db, actorId, householdId))) return { status: 'forbidden' }
  const { results } = await db
    .prepare(
      `SELECT i.id, i.kind, i.created_at AS createdAt, i.expires_at AS expiresAt
       FROM household_invites i
       WHERE i.household_id = ? AND i.revoked_at IS NULL AND (i.expires_at IS NULL OR i.expires_at > ?)
       ORDER BY i.created_at DESC, i.id DESC LIMIT 100`
    )
    .bind(householdId, now)
    .all<{ id: string; kind: string; createdAt: number; expiresAt: number | null }>()
  return {
    status: 'ok',
    invitations: results.map((row) => ({
      id: row.id,
      kind: row.kind,
      createdAt: row.createdAt,
      ...(row.expiresAt !== null ? { expiresAt: row.expiresAt } : {})
    }))
  }
}

/** Reviewer revokes an invitation and invalidates pending requests created from it. */
export async function revokeInvitation(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  inviteId: string,
  now: number
): Promise<'revoked' | 'unavailable'> {
  const op = 'invite.revoke'
  const key = crypto.randomUUID()
  await db.batch([
    db
      .prepare(
        `INSERT INTO idempotency_keys (actor_id, scope, operation, key, digest, status, response_json, created_at)
         SELECT ?, ?, ?, ?, ?, 200, '{}', ?
         FROM household_invites i
         JOIN households h ON h.id = i.household_id AND h.state = 'active'
         JOIN household_memberships m ON m.household_id = h.id AND m.user_id = ? AND m.ended_at IS NULL AND m.role IN ('owner', 'admin')
         JOIN app_users u ON u.id = m.user_id AND u.state = 'active'
         WHERE i.id = ? AND i.household_id = ? AND i.revoked_at IS NULL`
      )
      .bind(actorId, householdId, op, key, inviteId, now, actorId, inviteId, householdId),
    db
      .prepare(
        `UPDATE household_invites SET revoked_at = ?
         WHERE id = ? AND household_id = ? AND revoked_at IS NULL AND ${MARKER_EXISTS_SQL}`
      )
      .bind(now, inviteId, householdId, actorId, householdId, op, key),
    db
      .prepare(
        `UPDATE household_join_requests SET state = 'invalidated', resolved_at = ?, version = version + 1
         WHERE household_id = ? AND invite_id = ? AND state = 'pending' AND ${MARKER_EXISTS_SQL}`
      )
      .bind(now, householdId, inviteId, actorId, householdId, op, key),
    db
      .prepare(`UPDATE households SET version = version + 1 WHERE id = ? AND state = 'active' AND ${MARKER_EXISTS_SQL}`)
      .bind(householdId, actorId, householdId, op, key)
  ])
  return (await hasCommandMarker(db, actorId, householdId, op, key)) ? 'revoked' : 'unavailable'
}

/** Reviewer lists blocked applicants for the household. */
export async function listBlockedApplicants(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string
): Promise<{ status: 'ok'; blocks: Array<{ userId: string; createdAt: number }> } | { status: 'forbidden' }> {
  if (!(await isActiveReviewer(db, actorId, householdId))) return { status: 'forbidden' }
  const { results } = await db
    .prepare(
      `SELECT user_id AS userId, created_at AS createdAt
       FROM household_applicant_blocks
       WHERE household_id = ?
       ORDER BY created_at DESC, user_id LIMIT 100`
    )
    .bind(householdId)
    .all<{ userId: string; createdAt: number }>()
  return { status: 'ok', blocks: results }
}

/** Reviewer blocks an applicant and invalidates any pending request from them. */
export async function blockApplicant(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  targetUserId: string,
  now: number
): Promise<'blocked' | 'unavailable'> {
  if (!targetUserId || targetUserId === actorId) return 'unavailable'
  const op = 'applicant.block'
  const key = crypto.randomUUID()
  await db.batch([
    db
      .prepare(
        `INSERT INTO idempotency_keys (actor_id, scope, operation, key, digest, status, response_json, created_at)
         SELECT ?, ?, ?, ?, ?, 200, '{}', ?
         FROM households h
         JOIN household_memberships m ON m.household_id = h.id AND m.user_id = ? AND m.ended_at IS NULL AND m.role IN ('owner', 'admin')
         JOIN app_users reviewer ON reviewer.id = m.user_id AND reviewer.state = 'active'
         JOIN app_users target ON target.id = ? AND target.state = 'active'
         WHERE h.id = ? AND h.state = 'active'
           AND NOT EXISTS (SELECT 1 FROM household_memberships tm WHERE tm.household_id = h.id AND tm.user_id = target.id AND tm.ended_at IS NULL)`
      )
      .bind(actorId, householdId, op, key, targetUserId, now, actorId, targetUserId, householdId),
    db
      .prepare(
        `INSERT INTO household_applicant_blocks (household_id, user_id, created_at)
         SELECT ?, ?, ? WHERE ${MARKER_EXISTS_SQL}
         ON CONFLICT (household_id, user_id) DO NOTHING`
      )
      .bind(householdId, targetUserId, now, actorId, householdId, op, key),
    db
      .prepare(
        `UPDATE household_join_requests SET state = 'invalidated', resolved_at = ?, version = version + 1
         WHERE household_id = ? AND applicant_id = ? AND state = 'pending' AND ${MARKER_EXISTS_SQL}`
      )
      .bind(now, householdId, targetUserId, actorId, householdId, op, key)
  ])
  return (await hasCommandMarker(db, actorId, householdId, op, key)) ? 'blocked' : 'unavailable'
}

/** Reviewer lifts an applicant block; unblocking does not grant admission. */
export async function unblockApplicant(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  targetUserId: string
): Promise<'unblocked' | 'unavailable'> {
  if (!(await isActiveReviewer(db, actorId, householdId))) return 'unavailable'
  const result = await db
    .prepare('DELETE FROM household_applicant_blocks WHERE household_id = ? AND user_id = ?')
    .bind(householdId, targetUserId)
    .run()
  return (result.meta.changes ?? 0) > 0 ? 'unblocked' : 'unavailable'
}

export interface HouseholdOverview {
  id: string
  name: string
  timeZone: string
  memberLimit?: number
  version: number
  role: string
  membershipId: string
  members: Array<{ membershipId: string; userId: string; role: string; joinedAt: number }>
  ownershipOffers: Array<{ id: string; fromMembershipId: string; toMembershipId: string; createdAt: number }>
}

/** Return household metadata, active members, and pending ownership offer to an active member. */
export async function getHouseholdOverview(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string
): Promise<{ status: 'ok'; overview: HouseholdOverview } | { status: 'forbidden' }> {
  const self = await db
    .prepare(
      `SELECT h.id, h.name, h.time_zone AS timeZone, h.member_limit AS memberLimit, h.version,
              m.role, m.id AS membershipId
       FROM household_memberships m
       JOIN households h ON h.id = m.household_id AND h.state = 'active'
       JOIN app_users u ON u.id = m.user_id AND u.state = 'active'
       WHERE m.household_id = ? AND m.user_id = ? AND m.ended_at IS NULL`
    )
    .bind(householdId, actorId)
    .first<{ id: string; name: string; timeZone: string; memberLimit: number | null; version: number; role: string; membershipId: string }>()
  if (!self) return { status: 'forbidden' }

  const { results: members } = await db
    .prepare(
      `SELECT id AS membershipId, user_id AS userId, role, joined_at AS joinedAt
       FROM household_memberships
       WHERE household_id = ? AND ended_at IS NULL
       ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, joined_at, id LIMIT 1000`
    )
    .bind(householdId)
    .all<{ membershipId: string; userId: string; role: string; joinedAt: number }>()

  const { results: ownershipOffers } = await db
    .prepare(
      `SELECT id, from_membership_id AS fromMembershipId, to_membership_id AS toMembershipId, created_at AS createdAt
       FROM household_ownership_offers
       WHERE household_id = ? AND state = 'pending'
       LIMIT 1`
    )
    .bind(householdId)
    .all<{ id: string; fromMembershipId: string; toMembershipId: string; createdAt: number }>()

  return {
    status: 'ok',
    overview: {
      id: self.id,
      name: self.name,
      timeZone: self.timeZone,
      ...(self.memberLimit !== null ? { memberLimit: self.memberLimit } : {}),
      version: self.version,
      role: self.role,
      membershipId: self.membershipId,
      members,
      ownershipOffers
    }
  }
}

/** Update household name and/or time zone with optimistic version checking. */
export async function updateHouseholdSettings(
  db: D1LikeDatabase,
  actorId: string,
  input: { householdId: string; name: unknown; timeZone: unknown; expectedVersion: unknown }
): Promise<{ status: 'ok'; householdId: string; name: string; timeZone: string; version: number } | { status: 'invalid' | 'conflict' | 'forbidden' }> {
  if (
    typeof input.name !== 'string' ||
    typeof input.timeZone !== 'string' ||
    typeof input.expectedVersion !== 'number' ||
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1
  ) {
    return { status: 'invalid' }
  }
  const name = input.name.trim()
  const timeZone = input.timeZone.trim()
  if (!name || name.length > 100 || !timeZone || timeZone.length > 100 || !isValidTimeZone(timeZone)) {
    return { status: 'invalid' }
  }
  if (!(await isActiveReviewer(db, actorId, input.householdId))) return { status: 'forbidden' }

  const res = await db
    .prepare(
      `UPDATE households
       SET name = ?, time_zone = ?, version = version + 1
       WHERE id = ? AND state = 'active' AND version = ?
         AND EXISTS (
           SELECT 1 FROM household_memberships m
           JOIN app_users u ON u.id = m.user_id AND u.state = 'active'
           WHERE m.household_id = households.id AND m.user_id = ? AND m.ended_at IS NULL AND m.role IN ('owner', 'admin')
         )`
    )
    .bind(name, timeZone, input.householdId, input.expectedVersion, actorId)
    .run()

  if ((res.meta.changes ?? 0) === 0) {
    const stillReviewer = await isActiveReviewer(db, actorId, input.householdId)
    return { status: stillReviewer ? 'conflict' : 'forbidden' }
  }
  const updated = await db
    .prepare('SELECT id, name, time_zone AS timeZone, version FROM households WHERE id = ?')
    .bind(input.householdId)
    .first<{ id: string; name: string; timeZone: string; version: number }>()
  if (!updated) return { status: 'conflict' }
  return { status: 'ok', householdId: updated.id, name: updated.name, timeZone: updated.timeZone, version: updated.version }
}

/** Owner promotes a member to admin or demotes an admin to member. */
export async function setMemberRole(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  membershipId: string,
  nextRole: string,
  now: number
): Promise<'updated' | 'unavailable'> {
  if (nextRole !== 'admin' && nextRole !== 'member') return 'unavailable'
  const op = 'member.role'
  const key = crypto.randomUUID()
  await db.batch([
    db
      .prepare(
        `INSERT INTO idempotency_keys (actor_id, scope, operation, key, digest, status, response_json, created_at)
         SELECT ?, ?, ?, ?, ?, 200, '{}', ?
         FROM households h
         JOIN household_memberships owner_m ON owner_m.id = h.owner_membership_id AND owner_m.household_id = h.id
         JOIN app_users owner_u ON owner_u.id = owner_m.user_id AND owner_u.state = 'active'
         JOIN household_memberships target_m ON target_m.id = ? AND target_m.household_id = h.id
         WHERE h.id = ? AND h.state = 'active'
           AND owner_m.user_id = ? AND owner_m.ended_at IS NULL AND owner_m.role = 'owner'
           AND target_m.ended_at IS NULL AND target_m.id <> h.owner_membership_id
           AND target_m.role IN ('admin', 'member') AND target_m.role <> ?`
      )
      .bind(actorId, householdId, op, key, `${membershipId}:${nextRole}`, now, membershipId, householdId, actorId, nextRole),
    db
      .prepare(
        `UPDATE household_memberships SET role = ?
         WHERE id = ? AND household_id = ? AND ended_at IS NULL AND role IN ('admin', 'member') AND ${MARKER_EXISTS_SQL}`
      )
      .bind(nextRole, membershipId, householdId, actorId, householdId, op, key),
    db
      .prepare(
        `UPDATE households SET version = version + 1, auth_epoch = auth_epoch + 1
         WHERE id = ? AND state = 'active' AND ${MARKER_EXISTS_SQL}`
      )
      .bind(householdId, actorId, householdId, op, key)
  ])
  return (await hasCommandMarker(db, actorId, householdId, op, key)) ? 'updated' : 'unavailable'
}

/** Owner or admin removes an ordinary member with immediate loss of access. */
export async function removeMember(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  membershipId: string,
  now: number
): Promise<'removed' | 'unavailable'> {
  const op = 'member.remove'
  const key = crypto.randomUUID()
  await db.batch([
    db
      .prepare(
        `INSERT INTO idempotency_keys (actor_id, scope, operation, key, digest, status, response_json, created_at)
         SELECT ?, ?, ?, ?, ?, 200, '{}', ?
         FROM households h
         JOIN household_memberships actor_m ON actor_m.household_id = h.id AND actor_m.user_id = ? AND actor_m.ended_at IS NULL AND actor_m.role IN ('owner', 'admin')
         JOIN app_users actor_u ON actor_u.id = actor_m.user_id AND actor_u.state = 'active'
         JOIN household_memberships target_m ON target_m.id = ? AND target_m.household_id = h.id AND target_m.ended_at IS NULL
         WHERE h.id = ? AND h.state = 'active'
           AND target_m.role = 'member' AND target_m.user_id <> ? AND target_m.id <> h.owner_membership_id`
      )
      .bind(actorId, householdId, op, key, membershipId, now, actorId, membershipId, householdId, actorId),
    db
      .prepare(
        `UPDATE household_memberships SET ended_at = ?
         WHERE id = ? AND household_id = ? AND ended_at IS NULL AND role = 'member' AND ${MARKER_EXISTS_SQL}`
      )
      .bind(now, membershipId, householdId, actorId, householdId, op, key),
    db
      .prepare(
        `UPDATE household_ownership_offers SET state = 'invalidated', resolved_at = ?, version = version + 1
         WHERE household_id = ? AND to_membership_id = ? AND state = 'pending' AND ${MARKER_EXISTS_SQL}`
      )
      .bind(now, householdId, membershipId, actorId, householdId, op, key),
    db
      .prepare(
        `UPDATE households SET version = version + 1, auth_epoch = auth_epoch + 1
         WHERE id = ? AND state = 'active' AND ${MARKER_EXISTS_SQL}`
      )
      .bind(householdId, actorId, householdId, op, key)
  ])
  return (await hasCommandMarker(db, actorId, householdId, op, key)) ? 'removed' : 'unavailable'
}

/** Current owner offers ownership to an active household member, cancelling any stale offer. */
export async function offerOwnership(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  targetMembershipId: string,
  now: number
): Promise<{ status: 'offered'; offerId: string } | { status: 'unavailable' }> {
  const op = 'transfer.offer'
  const key = crypto.randomUUID()
  const offerId = `offer_${crypto.randomUUID()}`
  await db.batch([
    db
      .prepare(
        `INSERT INTO idempotency_keys (actor_id, scope, operation, key, digest, status, response_json, created_at)
         SELECT ?, ?, ?, ?, ?, 200, '{}', ?
         FROM households h
         JOIN household_memberships owner_m ON owner_m.id = h.owner_membership_id AND owner_m.household_id = h.id
         JOIN app_users owner_u ON owner_u.id = owner_m.user_id AND owner_u.state = 'active'
         JOIN household_memberships target_m ON target_m.id = ? AND target_m.household_id = h.id
         JOIN app_users target_u ON target_u.id = target_m.user_id AND target_u.state = 'active'
         WHERE h.id = ? AND h.state = 'active'
           AND owner_m.user_id = ? AND owner_m.ended_at IS NULL AND owner_m.role = 'owner'
           AND target_m.ended_at IS NULL AND target_m.id <> owner_m.id`
      )
      .bind(actorId, householdId, op, key, targetMembershipId, now, targetMembershipId, householdId, actorId),
    db
      .prepare(
        `UPDATE household_ownership_offers SET state = 'cancelled', resolved_at = ?, version = version + 1
         WHERE household_id = ? AND state = 'pending' AND ${MARKER_EXISTS_SQL}`
      )
      .bind(now, householdId, actorId, householdId, op, key),
    db
      .prepare(
        `INSERT INTO household_ownership_offers (id, household_id, from_membership_id, to_membership_id, state, created_at)
         SELECT ?, h.id, h.owner_membership_id, ?, 'pending', ?
         FROM households h WHERE h.id = ? AND h.state = 'active' AND ${MARKER_EXISTS_SQL}`
      )
      .bind(offerId, targetMembershipId, now, householdId, actorId, householdId, op, key),
    db
      .prepare(`UPDATE households SET version = version + 1 WHERE id = ? AND state = 'active' AND ${MARKER_EXISTS_SQL}`)
      .bind(householdId, actorId, householdId, op, key)
  ])
  return (await hasCommandMarker(db, actorId, householdId, op, key)) ? { status: 'offered', offerId } : { status: 'unavailable' }
}

/** Owner cancels a pending ownership offer. */
export async function cancelOwnershipOffer(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  offerId: string,
  now: number
): Promise<'cancelled' | 'unavailable'> {
  const result = await db
    .prepare(
      `UPDATE household_ownership_offers
       SET state = 'cancelled', resolved_at = ?, version = version + 1
       WHERE id = ? AND household_id = ? AND state = 'pending'
         AND EXISTS (
           SELECT 1 FROM households h
           JOIN household_memberships m ON m.id = h.owner_membership_id AND m.household_id = h.id
           JOIN app_users u ON u.id = m.user_id AND u.state = 'active'
           WHERE h.id = household_ownership_offers.household_id AND h.state = 'active'
             AND m.user_id = ? AND m.ended_at IS NULL AND m.role = 'owner'
             AND h.owner_membership_id = household_ownership_offers.from_membership_id
         )`
    )
    .bind(now, offerId, householdId, actorId)
    .run()
  return (result.meta.changes ?? 0) > 0 ? 'cancelled' : 'unavailable'
}

/** Named recipient declines a pending ownership offer. */
export async function declineOwnershipOffer(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  offerId: string,
  now: number
): Promise<'declined' | 'unavailable'> {
  const result = await db
    .prepare(
      `UPDATE household_ownership_offers
       SET state = 'declined', resolved_at = ?, version = version + 1
       WHERE id = ? AND household_id = ? AND state = 'pending'
         AND EXISTS (
           SELECT 1 FROM households h
           JOIN household_memberships m ON m.id = household_ownership_offers.to_membership_id AND m.household_id = h.id
           JOIN app_users u ON u.id = m.user_id AND u.state = 'active'
           WHERE h.id = household_ownership_offers.household_id AND h.state = 'active'
             AND m.user_id = ? AND m.ended_at IS NULL
         )`
    )
    .bind(now, offerId, householdId, actorId)
    .run()
  return (result.meta.changes ?? 0) > 0 ? 'declined' : 'unavailable'
}

/** Named active recipient accepts ownership, demoting the former owner atomically. */
export async function acceptOwnershipOffer(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  offerId: string,
  now: number
): Promise<'accepted' | 'unavailable'> {
  const op = 'transfer.accept'
  const key = crypto.randomUUID()
  await db.batch([
    db
      .prepare(
        `INSERT INTO idempotency_keys (actor_id, scope, operation, key, digest, status, response_json, created_at)
         SELECT ?, ?, ?, ?, ?, 200, '{}', ?
         FROM household_ownership_offers o
         JOIN households h ON h.id = o.household_id AND h.state = 'active' AND h.owner_membership_id = o.from_membership_id
         JOIN household_memberships from_m ON from_m.id = o.from_membership_id AND from_m.household_id = o.household_id AND from_m.ended_at IS NULL AND from_m.role = 'owner'
         JOIN app_users from_u ON from_u.id = from_m.user_id AND from_u.state = 'active'
         JOIN household_memberships to_m ON to_m.id = o.to_membership_id AND to_m.household_id = o.household_id AND to_m.ended_at IS NULL AND to_m.role <> 'owner'
         JOIN app_users to_u ON to_u.id = to_m.user_id AND to_u.state = 'active'
         WHERE o.id = ? AND o.household_id = ? AND o.state = 'pending' AND to_m.user_id = ?`
      )
      .bind(actorId, householdId, op, key, offerId, now, offerId, householdId, actorId),
    db
      .prepare(
        `UPDATE household_memberships SET role = 'member'
         WHERE household_id = ? AND ended_at IS NULL AND role = 'owner'
           AND id = (SELECT from_membership_id FROM household_ownership_offers WHERE id = ?)
           AND ${MARKER_EXISTS_SQL}`
      )
      .bind(householdId, offerId, actorId, householdId, op, key),
    db
      .prepare(
        `UPDATE household_memberships SET role = 'owner'
         WHERE household_id = ? AND ended_at IS NULL
           AND id = (SELECT to_membership_id FROM household_ownership_offers WHERE id = ?)
           AND ${MARKER_EXISTS_SQL}`
      )
      .bind(householdId, offerId, actorId, householdId, op, key),
    db
      .prepare(
        `UPDATE households
         SET owner_membership_id = (SELECT to_membership_id FROM household_ownership_offers WHERE id = ?),
             version = version + 1, auth_epoch = auth_epoch + 1
         WHERE id = ? AND state = 'active' AND ${MARKER_EXISTS_SQL}`
      )
      .bind(offerId, householdId, actorId, householdId, op, key),
    db
      .prepare(
        `UPDATE household_ownership_offers SET state = 'accepted', resolved_at = ?, version = version + 1
         WHERE id = ? AND household_id = ? AND state = 'pending' AND ${MARKER_EXISTS_SQL}`
      )
      .bind(now, offerId, householdId, actorId, householdId, op, key)
  ])
  return (await hasCommandMarker(db, actorId, householdId, op, key)) ? 'accepted' : 'unavailable'
}

/** Non-owner member leaves the household; owners must transfer or close first. */
export async function leaveHousehold(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  now: number
): Promise<'left' | 'owner_must_transfer' | 'last_member_must_close' | 'forbidden'> {
  const self = await db
    .prepare(
      `SELECT m.id, m.role
       FROM household_memberships m
       JOIN households h ON h.id = m.household_id AND h.state = 'active'
       JOIN app_users u ON u.id = m.user_id AND u.state = 'active'
       WHERE m.household_id = ? AND m.user_id = ? AND m.ended_at IS NULL`
    )
    .bind(householdId, actorId)
    .first<{ id: string; role: string }>()
  if (!self) return 'forbidden'
  if (self.role === 'owner') {
    const count = await db
      .prepare('SELECT count(*) AS n FROM household_memberships WHERE household_id = ? AND ended_at IS NULL')
      .bind(householdId)
      .first<{ n: number }>()
    return (count?.n ?? 1) > 1 ? 'owner_must_transfer' : 'last_member_must_close'
  }

  const op = 'household.leave'
  const key = crypto.randomUUID()
  await db.batch([
    db
      .prepare(
        `INSERT INTO idempotency_keys (actor_id, scope, operation, key, digest, status, response_json, created_at)
         SELECT ?, ?, ?, ?, ?, 200, '{}', ?
         FROM household_memberships m
         JOIN households h ON h.id = m.household_id AND h.state = 'active'
         JOIN app_users u ON u.id = m.user_id AND u.state = 'active'
         WHERE m.id = ? AND m.household_id = ? AND m.user_id = ? AND m.ended_at IS NULL AND m.role IN ('admin', 'member')`
      )
      .bind(actorId, householdId, op, key, self.id, now, self.id, householdId, actorId),
    db
      .prepare(
        `UPDATE household_memberships SET ended_at = ?
         WHERE id = ? AND household_id = ? AND user_id = ? AND ended_at IS NULL AND role IN ('admin', 'member') AND ${MARKER_EXISTS_SQL}`
      )
      .bind(now, self.id, householdId, actorId, actorId, householdId, op, key),
    db
      .prepare(
        `UPDATE household_ownership_offers SET state = 'invalidated', resolved_at = ?, version = version + 1
         WHERE household_id = ? AND to_membership_id = ? AND state = 'pending' AND ${MARKER_EXISTS_SQL}`
      )
      .bind(now, householdId, self.id, actorId, householdId, op, key),
    db
      .prepare(
        `UPDATE households SET version = version + 1, auth_epoch = auth_epoch + 1
         WHERE id = ? AND state = 'active' AND ${MARKER_EXISTS_SQL}`
      )
      .bind(householdId, actorId, householdId, op, key)
  ])
  return (await hasCommandMarker(db, actorId, householdId, op, key)) ? 'left' : 'forbidden'
}

/** Owner closes the household, ending all memberships, invites, requests, and offers. */
export async function closeHousehold(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  now: number
): Promise<'closed' | 'unavailable'> {
  const op = 'household.close'
  const key = crypto.randomUUID()
  await db.batch([
    db
      .prepare(
        `INSERT INTO idempotency_keys (actor_id, scope, operation, key, digest, status, response_json, created_at)
         SELECT ?, ?, ?, ?, ?, 200, '{}', ?
         FROM households h
         JOIN household_memberships m ON m.id = h.owner_membership_id AND m.household_id = h.id
         JOIN app_users u ON u.id = m.user_id AND u.state = 'active'
         WHERE h.id = ? AND h.state = 'active' AND m.user_id = ? AND m.ended_at IS NULL AND m.role = 'owner'`
      )
      .bind(actorId, householdId, op, key, householdId, now, householdId, actorId),
    db
      .prepare(
        `UPDATE households SET state = 'closed', version = version + 1, auth_epoch = auth_epoch + 1
         WHERE id = ? AND state = 'active' AND ${MARKER_EXISTS_SQL}`
      )
      .bind(householdId, actorId, householdId, op, key),
    db
      .prepare(
        `UPDATE household_memberships SET ended_at = ?
         WHERE household_id = ? AND ended_at IS NULL AND ${MARKER_EXISTS_SQL}`
      )
      .bind(now, householdId, actorId, householdId, op, key),
    db
      .prepare(
        `UPDATE household_invites SET revoked_at = ?
         WHERE household_id = ? AND revoked_at IS NULL AND ${MARKER_EXISTS_SQL}`
      )
      .bind(now, householdId, actorId, householdId, op, key),
    db
      .prepare(
        `UPDATE household_join_requests SET state = 'invalidated', resolved_at = ?, version = version + 1
         WHERE household_id = ? AND state = 'pending' AND ${MARKER_EXISTS_SQL}`
      )
      .bind(now, householdId, actorId, householdId, op, key),
    db
      .prepare(
        `UPDATE household_ownership_offers SET state = 'invalidated', resolved_at = ?, version = version + 1
         WHERE household_id = ? AND state = 'pending' AND ${MARKER_EXISTS_SQL}`
      )
      .bind(now, householdId, actorId, householdId, op, key)
  ])
  return (await hasCommandMarker(db, actorId, householdId, op, key)) ? 'closed' : 'unavailable'
}
