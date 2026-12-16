import type { D1LikeDatabase } from './d1-spike.ts'

export interface OperatorSession {
  subject: string
  mfa: boolean
}

const HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
}

export async function requireVerifiedOperator(
  db: D1LikeDatabase,
  session: OperatorSession,
  scope = 'ops:read'
): Promise<{ userId: string; scope: string } | null> {
  if (!session.mfa) return null
  const op = await db
    .prepare(
      `SELECT u.id AS user_id, o.scope AS scope
       FROM platform_operators o
       JOIN app_users u ON u.id = o.user_id
       WHERE u.clerk_subject = ? AND u.state = 'active' AND o.state = 'active' AND o.scope = ?`
    )
    .bind(session.subject, scope)
    .first<{ user_id: string; scope: string }>()
  return op ? { userId: op.user_id, scope: op.scope } : null
}

export async function writeAdminAudit(
  db: D1LikeDatabase,
  entry: {
    actorUserId: string
    scope: string
    action: string
    targetRef: string
    reason: string
    outcome: string
    requestId: string
    occurredAt: number
  }
): Promise<string | null> {
  const auditId = crypto.randomUUID()
  try {
    const auditResult = await db
      .prepare(
        `INSERT INTO admin_audit_log (id, actor_user_id, scope, action, target_ref, reason, outcome, request_id, occurred_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        auditId,
        entry.actorUserId,
        entry.scope,
        entry.action,
        entry.targetRef,
        entry.reason,
        entry.outcome,
        entry.requestId,
        entry.occurredAt
      )
      .run()
    return (auditResult?.meta?.changes ?? 0) === 1 ? auditId : null
  } catch {
    return null
  }
}

export async function handleOperatorSummary(
  db: D1LikeDatabase,
  session: OperatorSession,
  requestId: string,
  nowSeconds: number
): Promise<Response> {
  if (!session.mfa) {
    return Response.json(
      { error: { code: 'MFA_REQUIRED', message: 'Recent second factor is required.', requestId } },
      { status: 403, headers: HEADERS }
    )
  }

  const op = await requireVerifiedOperator(db, session, 'ops:read')
  if (!op) {
    return Response.json(
      { error: { code: 'FORBIDDEN', message: 'Operator capability required.', requestId } },
      { status: 403, headers: HEADERS }
    )
  }

  // Mandatory audit commit: if audit storage fails, fail closed before returning any summary.
  const auditId = await writeAdminAudit(db, {
    actorUserId: op.userId,
    scope: op.scope,
    action: 'ops.summary.read',
    targetRef: 'platform',
    reason: 'Routine summary check',
    outcome: 'allowed',
    requestId,
    occurredAt: nowSeconds
  })
  if (!auditId) {
    return Response.json(
      { error: { code: 'AUDIT_FAILED', message: 'Audit logging failed.', requestId } },
      { status: 500, headers: HEADERS }
    )
  }

  const usersCount = await db
    .prepare("SELECT count(*) AS n FROM app_users WHERE state = 'active'")
    .first<{ n: number }>()
  const pendingCount = await db
    .prepare("SELECT count(*) AS n FROM event_deliveries WHERE state IN ('pending', 'leased', 'failed')")
    .first<{ n: number }>()

  return Response.json(
    {
      authorized: true,
      scope: op.scope,
      activeUsers: usersCount?.n ?? 0,
      pendingDeliveries: pendingCount?.n ?? 0,
      auditId
    },
    { status: 200, headers: HEADERS }
  )
}
