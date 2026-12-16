import type { D1LikeDatabase } from './d1-spike.ts'

export interface EnqueueDeliveryInput {
  eventId: string
  eventType: string
  resourceRef: string
  resourceVersion: number
  destinationKey: string
  channel: 'room' | 'push' | 'email'
  nowSeconds: number
}

export async function enqueueOutboxDelivery(db: D1LikeDatabase, input: EnqueueDeliveryInput): Promise<void> {
  await db.batch([
    db
      .prepare(
        `INSERT INTO outbox_events (id, schema_version, event_type, resource_ref, resource_version, created_at)
         VALUES (?, 1, ?, ?, ?, ?)
         ON CONFLICT(id) DO NOTHING`
      )
      .bind(input.eventId, input.eventType, input.resourceRef, input.resourceVersion, input.nowSeconds),
    db
      .prepare(
        `INSERT INTO event_deliveries (event_id, destination_key, channel, state, attempt, next_retry_at, updated_at)
         VALUES (?, ?, ?, 'pending', 0, 0, ?)
         ON CONFLICT(event_id, destination_key) DO NOTHING`
      )
      .bind(input.eventId, input.destinationKey, input.channel, input.nowSeconds)
  ])
}

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

function fromBase64Url(encoded: string): Uint8Array {
  const padded = encoded.replaceAll('-', '+').replaceAll('_', '/') + '==='.slice((encoded.length + 3) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

async function signHmac(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data))
  return toBase64Url(new Uint8Array(sig))
}

export async function createUnsubscribeToken(email: string, secret: string, expiresAt: number): Promise<string> {
  const payload = JSON.stringify({ purpose: 'email-unsubscribe', email: email.trim().toLowerCase(), exp: expiresAt })
  const encodedPayload = toBase64Url(new TextEncoder().encode(payload))
  const sig = await signHmac(encodedPayload, secret)
  return `v1.${encodedPayload}.${sig}`
}

export async function verifyUnsubscribeToken(token: string, secret: string, nowSeconds: number): Promise<string | null> {
  const parts = token.split('.')
  if (parts.length !== 3 || parts[0] !== 'v1' || !parts[1] || !parts[2]) return null
  const expectedSig = await signHmac(parts[1], secret)
  if (expectedSig.length !== parts[2].length) return null
  let diff = 0
  for (let i = 0; i < expectedSig.length; i++) {
    diff |= expectedSig.charCodeAt(i) ^ parts[2].charCodeAt(i)
  }
  if (diff !== 0) return null

  try {
    const decoded = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[1]))) as {
      purpose?: string
      email?: string
      exp?: number
    }
    if (decoded.purpose !== 'email-unsubscribe' || typeof decoded.email !== 'string' || typeof decoded.exp !== 'number') {
      return null
    }
    if (decoded.exp < nowSeconds) return null
    return decoded.email
  } catch {
    return null
  }
}

export async function applyEmailUnsubscribe(
  db: D1LikeDatabase,
  email: string,
  reason: string,
  nowSeconds: number
): Promise<void> {
  const emailHash = await sha256Hex(email.trim().toLowerCase())
  await db
    .prepare(
      `INSERT INTO email_suppressions (email_hash, reason, suppressed_at)
       VALUES (?, ?, ?)
       ON CONFLICT(email_hash) DO UPDATE SET reason = excluded.reason, suppressed_at = excluded.suppressed_at`
    )
    .bind(emailHash, reason, nowSeconds)
    .run()
}

export interface ProcessDeliveriesOptions {
  nowSeconds: number
  leaseSeconds?: number
  maxAttempts?: number
  batchSize?: number
  isEligible: (row: { event_id: string; destination_key: string; channel: string }) => Promise<boolean>
  emailForDestination?: (destinationKey: string) => string | null
  send: (row: {
    event_id: string
    destination_key: string
    channel: string
  }) => Promise<{ status: number; providerRef?: string; errorCode?: string }>
}

export async function processDueDeliveries(db: D1LikeDatabase, opts: ProcessDeliveriesOptions) {
  const leaseSeconds = opts.leaseSeconds ?? 30
  const maxAttempts = opts.maxAttempts ?? 5
  const batchSize = opts.batchSize ?? 25
  const leaseToken = crypto.randomUUID()
  const leaseUntil = opts.nowSeconds + leaseSeconds

  const due = await db
    .prepare(
      `SELECT event_id, destination_key, channel, attempt
       FROM event_deliveries
       WHERE (state = 'pending')
          OR (state = 'leased' AND lease_until <= ?)
          OR (state = 'failed' AND next_retry_at <= ?)
       ORDER BY updated_at ASC
       LIMIT ?`
    )
    .bind(opts.nowSeconds, opts.nowSeconds, batchSize)
    .all<{ event_id: string; destination_key: string; channel: string; attempt: number }>()

  const summary = { claimed: 0, accepted: 0, suppressed: 0, retried: 0, deadLettered: 0, ambiguous: 0 }

  for (const row of due.results) {
    const claim = await db
      .prepare(
        `UPDATE event_deliveries
         SET state = 'leased', lease_token = ?, lease_until = ?, updated_at = ?
         WHERE event_id = ? AND destination_key = ?
           AND (
             state = 'pending'
             OR (state = 'leased' AND lease_until <= ?)
             OR (state = 'failed' AND next_retry_at <= ?)
           )`
      )
      .bind(leaseToken, leaseUntil, opts.nowSeconds, row.event_id, row.destination_key, opts.nowSeconds, opts.nowSeconds)
      .run()

    if ((claim?.meta?.changes ?? 0) !== 1) continue
    summary.claimed++

    const eligible = await opts.isEligible(row)
    let suppressed = !eligible
    if (!suppressed && row.channel === 'email' && opts.emailForDestination) {
      const email = opts.emailForDestination(row.destination_key)
      if (!email) {
        suppressed = true
      } else {
        const hash = await sha256Hex(email.trim().toLowerCase())
        const supRow = await db
          .prepare('SELECT 1 AS hit FROM email_suppressions WHERE email_hash = ?')
          .bind(hash)
          .first<{ hit: number }>()
        if (supRow) suppressed = true
      }
    }

    if (suppressed) {
      await db
        .prepare(
          `UPDATE event_deliveries
           SET state = 'suppressed', lease_token = NULL, lease_until = NULL, updated_at = ?
           WHERE event_id = ? AND destination_key = ? AND lease_token = ?`
        )
        .bind(opts.nowSeconds, row.event_id, row.destination_key, leaseToken)
        .run()
      summary.suppressed++
      continue
    }

    const nextAttempt = row.attempt + 1
    const result = await opts.send(row)
    if (result.status >= 200 && result.status < 300) {
      await db
        .prepare(
          `UPDATE event_deliveries
           SET state = 'accepted', attempt = ?, provider_ref = ?, lease_token = NULL, lease_until = NULL, updated_at = ?
           WHERE event_id = ? AND destination_key = ? AND lease_token = ?`
        )
        .bind(nextAttempt, result.providerRef ?? null, opts.nowSeconds, row.event_id, row.destination_key, leaseToken)
        .run()
      summary.accepted++
    } else if (result.status === 429 || result.status >= 500) {
      const dead = nextAttempt >= maxAttempts
      const backoffSeconds = Math.min(3600, 30 * 2 ** (nextAttempt - 1))
      await db
        .prepare(
          `UPDATE event_deliveries
           SET state = ?, attempt = ?, next_retry_at = ?, last_error_code = ?, lease_token = NULL, lease_until = NULL, updated_at = ?
           WHERE event_id = ? AND destination_key = ? AND lease_token = ?`
        )
        .bind(
          dead ? 'dead_letter' : 'failed',
          nextAttempt,
          opts.nowSeconds + backoffSeconds,
          result.errorCode ?? `HTTP_${result.status}`,
          opts.nowSeconds,
          row.event_id,
          row.destination_key,
          leaseToken
        )
        .run()
      if (dead) summary.deadLettered++
      else summary.retried++
    } else {
      await db
        .prepare(
          `UPDATE event_deliveries
           SET state = 'ambiguous', attempt = ?, last_error_code = ?, lease_token = NULL, lease_until = NULL, updated_at = ?
           WHERE event_id = ? AND destination_key = ? AND lease_token = ?`
        )
        .bind(nextAttempt, result.errorCode ?? `HTTP_${result.status}`, opts.nowSeconds, row.event_id, row.destination_key, leaseToken)
        .run()
      summary.ambiguous++
    }
  }

  return summary
}

export async function reconcileAfterRestore(
  db: D1LikeDatabase,
  opts: {
    resolveAmbiguous: (row: { event_id: string; destination_key: string; channel: string }) => Promise<'accepted' | 'failed'>
    objectExists: (opaqueKey: string) => Promise<boolean>
  }
): Promise<{ reconciledAmbiguous: number; missingFiles: string[] }> {
  const ambiguousRows = await db
    .prepare("SELECT event_id, destination_key, channel FROM event_deliveries WHERE state = 'ambiguous'")
    .all<{ event_id: string; destination_key: string; channel: string }>()

  let reconciledAmbiguous = 0
  for (const row of ambiguousRows.results) {
    const outcome = await opts.resolveAmbiguous(row)
    await db
      .prepare("UPDATE event_deliveries SET state = ?, lease_token = NULL, lease_until = NULL WHERE event_id = ? AND destination_key = ? AND state = 'ambiguous'")
      .bind(outcome, row.event_id, row.destination_key)
      .run()
    reconciledAmbiguous++
  }

  const activeFiles = await db
    .prepare("SELECT opaque_key FROM file_objects WHERE state = 'active'")
    .all<{ opaque_key: string }>()
  const missingFiles: string[] = []
  for (const file of activeFiles.results) {
    if (!(await opts.objectExists(file.opaque_key))) {
      missingFiles.push(file.opaque_key)
    }
  }

  return { reconciledAmbiguous, missingFiles }
}
