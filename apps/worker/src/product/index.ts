import { DurableObject } from 'cloudflare:workers'
import type {
  AppConfigResponse,
  BootstrapResponse,
  ErrorEnvelope,
  HealthResponse,
  UnsubscribeResponse
} from '../../../../packages/api-contract/generated/contract.ts'
import { handleOperatorCasesList, handleOperatorResolve } from './account-ops.ts'
import { handleDeepLinkRoutes } from './deep-links.ts'
import { createJwksVerifier, reconcileUser, verifyProductSession, type JwksVerifier } from './identity.ts'
import { handleOperatorSummary } from './operator.ts'
import { applyEmailUnsubscribe, verifyUnsubscribeToken } from './outbox.ts'
import { handleP3P7Get, handleP3P7Post, P3_P7_GET_PATHS, P3_P7_POST_PATHS } from './routes-p3-p7.ts'
import {
  acceptOwnershipOffer,
  blockApplicant,
  cancelMyJoinRequest,
  cancelOwnershipOffer,
  closeHousehold,
  declineJoinRequest,
  declineOwnershipOffer,
  getHouseholdOverview,
  leaveHousehold,
  listBlockedApplicants,
  listInvitations,
  listMyJoinRequests,
  offerOwnership,
  removeMember,
  revokeInvitation,
  setMemberRole,
  unblockApplicant,
  updateHouseholdSettings
} from './household-lifecycle.ts'
import { approveJoinRequest, createHousehold, issueInvitation, requestAdmission } from './households.ts'

export interface ProductEnv {
  ENVIRONMENT: string
  REGISTRATION_OPEN: string
  ALLOWED_ORIGIN: string
  CLERK_ISSUER: string
  CLERK_AUDIENCE: string
  CLERK_JWKS_URL: string
  CLERK_WEBHOOK_SIGNING_SECRET?: string
  UNSUBSCRIBE_SIGNING_SECRET?: string
  ANDROID_APP_ID?: string
  ANDROID_SHA256_CERT_FINGERPRINTS?: string
  APPLE_APP_IDS?: string
  DB: D1Database
  FILES: R2Bucket
  ROOMS: DurableObjectNamespace<ProductFlatRoom>
  DELIVERY_QUEUE?: Queue<unknown>
}

export class ProductFlatRoom extends DurableObject<ProductEnv> {
  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
      return errorEnvelope(426, 'UPGRADE_REQUIRED', 'WebSocket upgrade required.')
    }
    const userId = req.headers.get('x-user-id') ?? ''
    const householdId = req.headers.get('x-household-id') ?? ''
    const exp = Number(req.headers.get('x-exp') ?? '0')
    if (!userId || !householdId || !Number.isFinite(exp)) {
      return errorEnvelope(400, 'INVALID_REQUEST', 'Missing room context.')
    }
    const pair = new WebSocketPair()
    this.ctx.acceptWebSocket(pair[1])
    pair[1].serializeAttachment({ userId, householdId, exp })
    return new Response(null, { status: 101, webSocket: pair[0] })
  }

  async invalidate(householdId: string, eventType: string): Promise<void> {
    const now = Math.floor(Date.now() / 1000)
    for (const socket of this.ctx.getWebSockets()) {
      const attachment = socket.deserializeAttachment() as { userId?: string; householdId?: string; exp?: number } | null
      if (!attachment?.userId || attachment.householdId !== householdId || (attachment.exp ?? 0) <= now) {
        socket.close(1008, 'Reauthenticate')
        continue
      }
      const active = await this.env.DB.prepare(
        `SELECT 1 AS hit FROM household_memberships m
         JOIN households h ON h.id = m.household_id AND h.state = 'active'
         JOIN app_users u ON u.id = m.user_id AND u.state = 'active'
         WHERE m.household_id = ? AND m.user_id = ? AND m.ended_at IS NULL`
      )
        .bind(householdId, attachment.userId)
        .first<{ hit: number }>()
      if (!active) {
        socket.close(1008, 'Access revoked')
      } else {
        socket.send(JSON.stringify({ type: eventType, householdId }))
      }
    }
  }

  webSocketMessage(socket: WebSocket): void {
    socket.close(1008, 'Receive only')
  }
}

async function notifyRoom(env: ProductEnv, householdId: string, eventType: string): Promise<void> {
  try {
    await env.ROOMS?.getByName(householdId).invalidate(householdId, eventType)
  } catch {
    // Room notification is best-effort invalidation; D1 remains authoritative.
  }
}

const BASE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
}

function errorEnvelope(status: number, code: string, message: string): Response {
  const payload: ErrorEnvelope = { error: { code, message, requestId: crypto.randomUUID() } }
  return Response.json(payload, { status, headers: BASE_HEADERS })
}

let cachedVerifierUrl = ''
let cachedVerifier: JwksVerifier | null = null

function getVerifier(jwksUrl: string): JwksVerifier {
  if (!cachedVerifier || cachedVerifierUrl !== jwksUrl) {
    cachedVerifierUrl = jwksUrl
    cachedVerifier = createJwksVerifier({ jwksUrl })
  }
  return cachedVerifier
}

const AUTH_GET_PATHS = new Set([
  '/api/v1/me/bootstrap',
  '/api/v1/me/join-requests',
  '/api/v1/households/events',
  '/api/v1/admin/summary',
  ...P3_P7_GET_PATHS
])

const AUTH_POST_PATHS = new Set([
  '/api/v1/households',
  '/api/v1/households/overview',
  '/api/v1/households/settings',
  '/api/v1/households/members/role',
  '/api/v1/households/members/remove',
  '/api/v1/households/transfers/offer',
  '/api/v1/households/transfers/cancel',
  '/api/v1/households/transfers/decline',
  '/api/v1/households/transfers/accept',
  '/api/v1/households/leave',
  '/api/v1/households/close',
  '/api/v1/invitations',
  '/api/v1/invitations/list',
  '/api/v1/invitations/revoke',
  '/api/v1/join-requests',
  '/api/v1/join-requests/list',
  '/api/v1/join-requests/approve',
  '/api/v1/join-requests/decline',
  '/api/v1/join-requests/cancel',
  '/api/v1/blocks/list',
  '/api/v1/blocks/add',
  '/api/v1/blocks/lift',
  ...P3_P7_POST_PATHS
])

async function handleHouseholdPost(
  pathname: string,
  env: ProductEnv,
  userId: string,
  body: Record<string, unknown>,
  nowSeconds: number
): Promise<Response> {
  if (pathname === '/api/v1/invitations') {
    if (typeof body.householdId !== 'string' || typeof body.token !== 'string' ||
        typeof body.expiresAt !== 'number' || typeof body.memberLimit !== 'number') {
      return errorEnvelope(400, 'INVALID_REQUEST', 'Invalid invitation details.')
    }
    const status = await issueInvitation(env.DB, userId, {
      householdId: body.householdId, token: body.token, expiresAt: body.expiresAt, memberLimit: body.memberLimit
    }, nowSeconds)
    if (status !== 'ok') return errorEnvelope(403, 'UNAVAILABLE', 'Invitation could not be created.')
    return Response.json({ status: 'issued' }, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/join-requests') {
    if (typeof body.token !== 'string') return errorEnvelope(400, 'INVALID_REQUEST', 'Invalid invitation.')
    const status = await requestAdmission(env.DB, userId, body.token, nowSeconds)
    if (status !== 'pending') return errorEnvelope(404, 'UNAVAILABLE', 'Invitation is unavailable.')
    return Response.json({ status }, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/join-requests/cancel') {
    if (typeof body.requestId !== 'string') return errorEnvelope(400, 'INVALID_REQUEST', 'Invalid request.')
    const status = await cancelMyJoinRequest(env.DB, userId, body.requestId, nowSeconds)
    if (status !== 'cancelled') return errorEnvelope(409, 'UNAVAILABLE', 'Request cannot be cancelled.')
    return Response.json({ status }, { headers: BASE_HEADERS })
  }
  if (typeof body.householdId !== 'string') return errorEnvelope(400, 'INVALID_REQUEST', 'Invalid household.')
  const householdId = body.householdId

  if (pathname === '/api/v1/join-requests/approve') {
    if (typeof body.requestId !== 'string') return errorEnvelope(400, 'INVALID_REQUEST', 'Invalid request.')
    const status = await approveJoinRequest(env.DB, userId, householdId, body.requestId, nowSeconds)
    if (status !== 'approved') return errorEnvelope(409, 'UNAVAILABLE', 'Request cannot be approved. Refresh and review it.')
    await notifyRoom(env, householdId, 'membership.approved')
    return Response.json({ status }, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/join-requests/decline') {
    if (typeof body.requestId !== 'string') return errorEnvelope(400, 'INVALID_REQUEST', 'Invalid request.')
    const status = await declineJoinRequest(env.DB, userId, householdId, body.requestId, nowSeconds)
    if (status !== 'declined') return errorEnvelope(409, 'UNAVAILABLE', 'Request cannot be declined.')
    return Response.json({ status }, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/join-requests/list') {
    const reviewer = await env.DB.prepare(`SELECT 1 AS hit FROM household_memberships m JOIN households h ON h.id = m.household_id
      WHERE m.household_id = ? AND m.user_id = ? AND m.ended_at IS NULL AND m.role IN ('owner', 'admin') AND h.state = 'active'`)
      .bind(householdId, userId).first()
    if (!reviewer) return errorEnvelope(403, 'FORBIDDEN', 'Reviewer access required.')
    const { results } = await env.DB.prepare(`SELECT r.id, r.applicant_id AS applicantId FROM household_join_requests r
      WHERE r.household_id = ? AND r.state = 'pending' AND EXISTS (
        SELECT 1 FROM household_memberships m JOIN households h ON h.id = m.household_id
        WHERE m.household_id = r.household_id AND m.user_id = ? AND m.ended_at IS NULL AND m.role IN ('owner', 'admin') AND h.state = 'active')
      ORDER BY r.created_at, r.id LIMIT 100`)
      .bind(householdId, userId).all<{ id: string; applicantId: string }>()
    return Response.json({ requests: results }, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/invitations/list') {
    const result = await listInvitations(env.DB, userId, householdId, nowSeconds)
    if (result.status !== 'ok') return errorEnvelope(403, 'FORBIDDEN', 'Reviewer access required.')
    return Response.json({ invitations: result.invitations }, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/invitations/revoke') {
    if (typeof body.inviteId !== 'string') return errorEnvelope(400, 'INVALID_REQUEST', 'Invalid invitation.')
    const status = await revokeInvitation(env.DB, userId, householdId, body.inviteId, nowSeconds)
    if (status !== 'revoked') return errorEnvelope(409, 'UNAVAILABLE', 'Invitation cannot be revoked.')
    return Response.json({ status }, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/blocks/list') {
    const result = await listBlockedApplicants(env.DB, userId, householdId)
    if (result.status !== 'ok') return errorEnvelope(403, 'FORBIDDEN', 'Reviewer access required.')
    return Response.json({ blocks: result.blocks }, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/blocks/add') {
    if (typeof body.userId !== 'string') return errorEnvelope(400, 'INVALID_REQUEST', 'Invalid applicant.')
    const status = await blockApplicant(env.DB, userId, householdId, body.userId, nowSeconds)
    if (status !== 'blocked') return errorEnvelope(409, 'UNAVAILABLE', 'Applicant cannot be blocked.')
    return Response.json({ status }, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/blocks/lift') {
    if (typeof body.userId !== 'string') return errorEnvelope(400, 'INVALID_REQUEST', 'Invalid applicant.')
    const status = await unblockApplicant(env.DB, userId, householdId, body.userId)
    if (status !== 'unblocked') return errorEnvelope(409, 'UNAVAILABLE', 'Block could not be removed.')
    return Response.json({ status }, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/households/overview') {
    const result = await getHouseholdOverview(env.DB, userId, householdId)
    if (result.status !== 'ok') return errorEnvelope(403, 'FORBIDDEN', 'Household access unavailable.')
    return Response.json(result.overview, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/households/settings') {
    const result = await updateHouseholdSettings(env.DB, userId, {
      householdId, name: body.name, timeZone: body.timeZone, expectedVersion: body.expectedVersion
    })
    if (result.status === 'invalid') return errorEnvelope(400, 'INVALID_REQUEST', 'Valid household details are required.')
    if (result.status === 'conflict') return errorEnvelope(409, 'VERSION_CONFLICT', 'Household was updated elsewhere. Refresh and retry.')
    if (result.status !== 'ok') return errorEnvelope(403, 'FORBIDDEN', 'Reviewer access required.')
    await notifyRoom(env, householdId, 'household.updated')
    return Response.json({
      householdId: result.householdId, name: result.name, timeZone: result.timeZone, version: result.version
    }, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/households/members/role') {
    if (typeof body.membershipId !== 'string' || typeof body.role !== 'string') {
      return errorEnvelope(400, 'INVALID_REQUEST', 'Invalid role update.')
    }
    const status = await setMemberRole(env.DB, userId, householdId, body.membershipId, body.role, nowSeconds)
    if (status !== 'updated') return errorEnvelope(409, 'UNAVAILABLE', 'Role cannot be changed.')
    await notifyRoom(env, householdId, 'membership.role_changed')
    return Response.json({ status }, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/households/members/remove') {
    if (typeof body.membershipId !== 'string') return errorEnvelope(400, 'INVALID_REQUEST', 'Invalid member.')
    const status = await removeMember(env.DB, userId, householdId, body.membershipId, nowSeconds)
    if (status !== 'removed') return errorEnvelope(409, 'UNAVAILABLE', 'Member cannot be removed.')
    await notifyRoom(env, householdId, 'membership.revoked')
    return Response.json({ status }, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/households/transfers/offer') {
    if (typeof body.membershipId !== 'string') return errorEnvelope(400, 'INVALID_REQUEST', 'Invalid recipient.')
    const result = await offerOwnership(env.DB, userId, householdId, body.membershipId, nowSeconds)
    if (result.status !== 'offered') return errorEnvelope(409, 'UNAVAILABLE', 'Ownership offer unavailable.')
    return Response.json(result, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/households/transfers/cancel') {
    if (typeof body.offerId !== 'string') return errorEnvelope(400, 'INVALID_REQUEST', 'Invalid offer.')
    const status = await cancelOwnershipOffer(env.DB, userId, householdId, body.offerId, nowSeconds)
    if (status !== 'cancelled') return errorEnvelope(409, 'UNAVAILABLE', 'Offer cannot be cancelled.')
    return Response.json({ status }, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/households/transfers/decline') {
    if (typeof body.offerId !== 'string') return errorEnvelope(400, 'INVALID_REQUEST', 'Invalid offer.')
    const status = await declineOwnershipOffer(env.DB, userId, householdId, body.offerId, nowSeconds)
    if (status !== 'declined') return errorEnvelope(409, 'UNAVAILABLE', 'Offer cannot be declined.')
    return Response.json({ status }, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/households/transfers/accept') {
    if (typeof body.offerId !== 'string') return errorEnvelope(400, 'INVALID_REQUEST', 'Invalid offer.')
    const status = await acceptOwnershipOffer(env.DB, userId, householdId, body.offerId, nowSeconds)
    if (status !== 'accepted') return errorEnvelope(409, 'UNAVAILABLE', 'Ownership transfer unavailable.')
    await notifyRoom(env, householdId, 'ownership.transferred')
    return Response.json({ status }, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/households/leave') {
    const status = await leaveHousehold(env.DB, userId, householdId, nowSeconds)
    if (status === 'forbidden') return errorEnvelope(403, 'FORBIDDEN', 'Household access unavailable.')
    if (status === 'owner_must_transfer') return errorEnvelope(409, 'OWNER_MUST_TRANSFER', 'Transfer ownership or close the household before leaving.')
    if (status === 'last_member_must_close') return errorEnvelope(409, 'CLOSE_REQUIRED', 'Close the household because you are the last member.')
    await notifyRoom(env, householdId, 'membership.left')
    return Response.json({ status }, { headers: BASE_HEADERS })
  }
  if (pathname === '/api/v1/households/close') {
    const status = await closeHousehold(env.DB, userId, householdId, nowSeconds)
    if (status !== 'closed') return errorEnvelope(409, 'UNAVAILABLE', 'Household cannot be closed.')
    await notifyRoom(env, householdId, 'household.closed')
    return Response.json({ status }, { headers: BASE_HEADERS })
  }
  return errorEnvelope(404, 'NOT_FOUND', 'Route not found.')
}

export function createProductWorker(customVerifier?: JwksVerifier) {
  return {
    async fetch(req: Request, env: ProductEnv): Promise<Response> {
      const requestId = crypto.randomUUID()
      const url = new URL(req.url)
      const { pathname } = url
      const origin = req.headers.get('origin')
      if (origin && origin !== env.ALLOWED_ORIGIN) {
        return errorEnvelope(403, 'ORIGIN_FORBIDDEN', 'Origin is not permitted.')
      }

      if (req.method === 'GET') {
        const deepLinkResponse = handleDeepLinkRoutes(pathname, env)
        if (deepLinkResponse) return deepLinkResponse
      }

      if (req.method === 'GET' && pathname === '/api/v1/health') {
        const payload: HealthResponse = {
          ok: true,
          environment: env.ENVIRONMENT,
          registrationOpen: env.REGISTRATION_OPEN === 'true'
        }
        return Response.json(payload, { status: 200, headers: BASE_HEADERS })
      }

      if (req.method === 'GET' && pathname === '/api/v1/config') {
        const payload: AppConfigResponse = {
          minSupportedBuild: 1,
          maintenance: false,
          registrationOpen: env.REGISTRATION_OPEN === 'true'
        }
        return Response.json(payload, { status: 200, headers: BASE_HEADERS })
      }

      if (req.method === 'POST' && pathname === '/api/v1/me/email/unsubscribe') {
        if (!env.UNSUBSCRIBE_SIGNING_SECRET) {
          return errorEnvelope(503, 'UNAVAILABLE', 'Unsubscribe verification unavailable.')
        }
        const body = (await req.json().catch(() => null)) as { token?: unknown } | null
        if (!body || typeof body.token !== 'string' || body.token.length < 10 || body.token.length > 512) {
          return errorEnvelope(400, 'INVALID_REQUEST', 'Valid unsubscribe token is required.')
        }
        const nowSeconds = Math.floor(Date.now() / 1000)
        const email = await verifyUnsubscribeToken(body.token, env.UNSUBSCRIBE_SIGNING_SECRET, nowSeconds)
        if (!email) {
          return errorEnvelope(401, 'INVALID_TOKEN', 'Unsubscribe token is invalid or expired.')
        }
        await applyEmailUnsubscribe(env.DB, email, 'user_opt_out', nowSeconds)
        const payload: UnsubscribeResponse = { ok: true, suppressed: true }
        return Response.json(payload, { status: 200, headers: BASE_HEADERS })
      }

      if ((req.method === 'GET' && AUTH_GET_PATHS.has(pathname)) || (req.method === 'POST' && AUTH_POST_PATHS.has(pathname))) {
        const verifier = customVerifier ?? getVerifier(env.CLERK_JWKS_URL)
        const nowSeconds = Math.floor(Date.now() / 1000)
        const session = await verifyProductSession(req, env, env.DB, verifier, nowSeconds)
        if (!session) {
          return errorEnvelope(401, 'UNAUTHORIZED', 'Valid session required.')
        }
        let user
        try {
          user = await reconcileUser(env.DB, session.subject, nowSeconds)
          if (user.state !== 'active') throw new Error('ACCOUNT_INACTIVE')
        } catch {
          return errorEnvelope(403, 'FORBIDDEN', 'Account is not active.')
        }
        if (pathname === '/api/v1/me/bootstrap') {
          const { results: households } = await env.DB.prepare(
            `SELECT h.id, h.name, m.role FROM household_memberships m
             JOIN households h ON h.id = m.household_id
             WHERE m.user_id = ? AND m.ended_at IS NULL AND h.state = 'active'
             ORDER BY h.name, h.id LIMIT 100`
          ).bind(user.id).all<{ id: string; name: string; role: string }>()
          const payload: BootstrapResponse = { userId: user.id, households }
          return Response.json(payload, { status: 200, headers: BASE_HEADERS })
        }
        if (pathname === '/api/v1/me/join-requests') {
          const requests = await listMyJoinRequests(env.DB, user.id)
          return Response.json({ requests }, { status: 200, headers: BASE_HEADERS })
        }
        if (pathname === '/api/v1/households/events') {
          const householdId = url.searchParams.get('householdId') ?? ''
          if (!householdId) return errorEnvelope(400, 'INVALID_REQUEST', 'Household ID is required.')
          const active = await env.DB.prepare(
            `SELECT 1 AS hit FROM household_memberships m
             JOIN households h ON h.id = m.household_id AND h.state = 'active'
             WHERE m.household_id = ? AND m.user_id = ? AND m.ended_at IS NULL`
          ).bind(householdId, user.id).first<{ hit: number }>()
          if (!active) return errorEnvelope(403, 'FORBIDDEN', 'Household access unavailable.')
          return env.ROOMS.getByName(householdId).fetch(
            new Request(req.url, {
              headers: {
                upgrade: req.headers.get('upgrade') ?? '',
                'x-user-id': user.id,
                'x-household-id': householdId,
                'x-exp': String(session.expiresAt)
              }
            })
          )
        }
        if (pathname === '/api/v1/households') {
          const body = await req.json().catch(() => null) as { name?: unknown; timeZone?: unknown } | null
          if (!body || typeof body !== 'object' || Array.isArray(body) ||
              Object.keys(body).some((key) => key !== 'name' && key !== 'timeZone')) {
            return errorEnvelope(400, 'INVALID_REQUEST', 'Valid household details are required.')
          }
          const result = await createHousehold(env.DB, user.id, req.headers.get('Idempotency-Key') ?? '',
            { name: body.name, timeZone: body.timeZone }, nowSeconds)
          if (result.status === 'invalid') return errorEnvelope(400, 'INVALID_REQUEST', 'Valid household details are required.')
          if (result.status === 'conflict') return errorEnvelope(409, 'IDEMPOTENCY_CONFLICT', 'Request key was used for different details.')
          if (result.status === 'forbidden') return errorEnvelope(403, 'FORBIDDEN', 'Household access is unavailable.')
          if (result.status !== 'ok') return errorEnvelope(500, 'INTERNAL_ERROR', 'Household creation failed.')
          const { householdId, name, timeZone } = result
          return Response.json({ householdId, name, timeZone }, { status: 200, headers: BASE_HEADERS })
        }
        if (pathname === '/api/v1/admin/cases') {
          return handleOperatorCasesList(env.DB, session, requestId, nowSeconds)
        }
        if (P3_P7_GET_PATHS.has(pathname)) {
          return handleP3P7Get(pathname, env.DB, user.id, BASE_HEADERS)
        }
        if (req.method === 'POST') {
          const body = await req.json().catch(() => null) as Record<string, unknown> | null
          if (!body || typeof body !== 'object' || Array.isArray(body)) return errorEnvelope(400, 'INVALID_REQUEST', 'Invalid request.')
          if (pathname === '/api/v1/admin/cases/resolve') {
            return handleOperatorResolve(
              env.DB,
              session,
              requestId,
              { kind: body.kind === 'error' ? 'error' : 'case', id: String(body.id ?? ''), note: typeof body.note === 'string' ? body.note : undefined },
              nowSeconds
            )
          }
          if (P3_P7_POST_PATHS.has(pathname)) {
            return handleP3P7Post(
              pathname,
              { db: env.DB, files: env.FILES, notifyRoom: (hId, evt) => notifyRoom(env, hId, evt) },
              user.id,
              body,
              nowSeconds,
              BASE_HEADERS
            )
          }
          return handleHouseholdPost(pathname, env, user.id, body, nowSeconds)
        }
        return handleOperatorSummary(env.DB, session, requestId, nowSeconds)
      }

      return errorEnvelope(404, 'NOT_FOUND', 'Route not found.')
    }
  } satisfies ExportedHandler<ProductEnv>
}

export default createProductWorker()
