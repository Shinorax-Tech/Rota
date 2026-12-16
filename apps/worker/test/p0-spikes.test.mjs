import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'

const fixturesPromise = import('../../../packages/test-fixtures/src/index.ts')
const identityPromise = import('../src/product/identity.ts')
const operatorPromise = import('../src/product/operator.ts')
const outboxPromise = import('../src/product/outbox.ts')
const filesPromise = import('../src/product/files.ts')

const repoRoot = join(import.meta.dirname, '../../..')
const bootstrapSql = readFileSync(join(repoRoot, 'apps/worker/src/db/product-migrations/0001_bootstrap.sql'), 'utf8')

function createProductTestDb(t) {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  sqlite.exec(bootstrapSql)
  const db = {
    prepare(sql) {
      const query = sqlite.prepare(sql)
      let values = []
      return {
        bind(...args) {
          values = args
          return this
        },
        first: () => query.get(...values) ?? null,
        all: () => ({ results: query.all(...values) }),
        run: () => ({ meta: query.run(...values) }),
        execute: () => (query.columns().length ? { results: query.all(...values) } : { meta: query.run(...values) })
      }
    },
    batch(stmts) {
      sqlite.exec('BEGIN')
      try {
        const result = stmts.map((s) => s.execute())
        sqlite.exec('COMMIT')
        return result
      } catch (err) {
        sqlite.exec('ROLLBACK')
        throw err
      }
    }
  }
  return { sqlite, db }
}

test('Spike A (Queue 02): JWKS rotation, outage fail-closed, and immediate session revocation', async (t) => {
  const { TrustedClock, FIXTURE_PRINCIPALS } = await fixturesPromise
  const { createJwksVerifier, verifyProductSession, revokeSession, reconcileUser } = await identityPromise
  const { db } = createProductTestDb(t)
  const clock = new TrustedClock(1_765_800_000)

  const key1 = await generateKeyPair('RS256')
  const key2 = await generateKeyPair('RS256')
  const jwk1 = { ...(await exportJWK(key1.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' }
  const jwk2 = { ...(await exportJWK(key2.publicKey)), kid: 'k2', alg: 'RS256', use: 'sig' }

  let mode = 'key1'
  const verifier = createJwksVerifier({
    jwksUrl: 'https://clerk.staging.rota.invalid/.well-known/jwks.json',
    nowSeconds: () => clock.nowSeconds(),
    fetchFn: async () => {
      if (mode === 'outage') return new Response('down', { status: 503 })
      const keys = mode === 'key1' ? [jwk1] : [jwk1, jwk2]
      return Response.json({ keys })
    }
  })

  const env = {
    CLERK_ISSUER: 'https://clerk.staging.rota.invalid',
    CLERK_AUDIENCE: 'rota-api-staging',
    ALLOWED_ORIGIN: 'https://admin.staging.rota.invalid'
  }

  const sign = (priv, kid, sub, sid, claims = {}) =>
    new SignJWT({ sub, sid, iss: env.CLERK_ISSUER, aud: env.CLERK_AUDIENCE, azp: env.ALLOWED_ORIGIN, ...claims })
      .setProtectedHeader({ alg: 'RS256', kid })
      .setIssuedAt(clock.nowSeconds())
      .setExpirationTime(clock.nowSeconds() + 300)
      .sign(priv)

  await reconcileUser(db, FIXTURE_PRINCIPALS.A.subject, clock.nowSeconds())

  // Key 1 verifies cleanly
  const tok1 = await sign(key1.privateKey, 'k1', FIXTURE_PRINCIPALS.A.subject, 'sid_1')
  const id1 = await verifyProductSession(
    new Request('https://api.test/x', { headers: { authorization: `Bearer ${tok1}` } }),
    env,
    db,
    verifier,
    clock.nowSeconds()
  )
  assert.equal(id1?.subject, FIXTURE_PRINCIPALS.A.subject)

  // Key rotation: k2 arrives while k1 is cached -> verifier refreshes JWKS and accepts k2
  mode = 'rotated'
  const tok2 = await sign(key2.privateKey, 'k2', FIXTURE_PRINCIPALS.A.subject, 'sid_1')
  const id2 = await verifyProductSession(
    new Request('https://api.test/x', { headers: { authorization: `Bearer ${tok2}` } }),
    env,
    db,
    verifier,
    clock.nowSeconds()
  )
  assert.equal(id2?.subject, FIXTURE_PRINCIPALS.A.subject)

  // Immediate session revocation rejects an otherwise unexpired JWT
  await revokeSession(db, {
    sid: 'sid_1',
    clerkSubject: FIXTURE_PRINCIPALS.A.subject,
    revokedAt: clock.nowSeconds(),
    expiresAt: clock.nowSeconds() + 300
  })
  const revokedResult = await verifyProductSession(
    new Request('https://api.test/x', { headers: { authorization: `Bearer ${tok2}` } }),
    env,
    db,
    verifier,
    clock.nowSeconds()
  )
  assert.equal(revokedResult, null)

  // JWKS outage on unknown kid fails closed (even past cooldown and past cache TTL)
  mode = 'outage'
  clock.advanceSeconds(350)
  const tok3 = await sign(key2.privateKey, 'k2', FIXTURE_PRINCIPALS.A.subject, 'sid_2')
  const outageResult = await verifyProductSession(
    new Request('https://api.test/x', { headers: { authorization: `Bearer ${tok3}` } }),
    env,
    db,
    verifier,
    clock.nowSeconds()
  )
  assert.equal(outageResult, null)
})

test('Spike B (Queue 03): Flat owner denied operator summary; MFA + platform scope + mandatory audit required', async (t) => {
  const { TrustedClock, FIXTURE_PRINCIPALS } = await fixturesPromise
  const { reconcileUser } = await identityPromise
  const { handleOperatorSummary } = await operatorPromise
  const { sqlite, db } = createProductTestDb(t)
  const clock = new TrustedClock(1_765_800_000)

  const ownerUser = await reconcileUser(db, FIXTURE_PRINCIPALS.A.subject, clock.nowSeconds())
  const opUser = await reconcileUser(db, FIXTURE_PRINCIPALS.OP_VALID.subject, clock.nowSeconds())
  const wrongScopeUser = await reconcileUser(db, FIXTURE_PRINCIPALS.OP_WRONG_SCOPE.subject, clock.nowSeconds())

  sqlite
    .prepare("INSERT INTO platform_operators (user_id, scope, state, granted_at) VALUES (?, 'ops:read', 'active', ?)")
    .run(opUser.id, clock.nowSeconds())
  sqlite
    .prepare("INSERT INTO platform_operators (user_id, scope, state, granted_at) VALUES (?, 'feedback:read', 'active', ?)")
    .run(wrongScopeUser.id, clock.nowSeconds())

  // Flat owner without platform operator record is denied (403)
  const ownerRes = await handleOperatorSummary(db, { subject: ownerUser.clerk_subject, mfa: true }, 'req-1', clock.nowSeconds())
  assert.equal(ownerRes.status, 403)

  // Valid operator without recent MFA is denied (403)
  const noMfaRes = await handleOperatorSummary(db, { subject: opUser.clerk_subject, mfa: false }, 'req-2', clock.nowSeconds())
  assert.equal(noMfaRes.status, 403)

  // Operator with wrong scope is denied (403)
  const wrongScopeRes = await handleOperatorSummary(db, { subject: wrongScopeUser.clerk_subject, mfa: true }, 'req-3', clock.nowSeconds())
  assert.equal(wrongScopeRes.status, 403)

  // Valid operator with recent MFA succeeds and writes immutable audit row
  const okRes = await handleOperatorSummary(db, { subject: opUser.clerk_subject, mfa: true }, 'req-4', clock.nowSeconds())
  assert.equal(okRes.status, 200)
  const body = await okRes.json()
  assert.equal(body.authorized, true)
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM admin_audit_log WHERE outcome = 'allowed'").get().n, 1)

  // Mandatory audit fail-closed: if audit insert aborts, sensitive summary must NOT be returned
  sqlite.exec("CREATE TRIGGER abort_audit BEFORE INSERT ON admin_audit_log BEGIN SELECT RAISE(ABORT, 'audit_down'); END")
  const failClosedRes = await handleOperatorSummary(db, { subject: opUser.clerk_subject, mfa: true }, 'req-5', clock.nowSeconds())
  assert.equal(failClosedRes.status, 500)
})

test('Spike C (Queue 04): Outbox lease reclaim after crash, unsubscribe suppression, outage DLQ, and restore reconciliation', async (t) => {
  const { TrustedClock } = await fixturesPromise
  const {
    enqueueOutboxDelivery,
    processDueDeliveries,
    createUnsubscribeToken,
    verifyUnsubscribeToken,
    applyEmailUnsubscribe,
    reconcileAfterRestore
  } = await outboxPromise
  const { sqlite, db } = createProductTestDb(t)
  const clock = new TrustedClock(1_765_800_000)

  await enqueueOutboxDelivery(db, {
    eventId: 'evt-1',
    eventType: 'chore.assigned',
    resourceRef: 'job-1',
    resourceVersion: 1,
    destinationKey: 'push:dev-1',
    channel: 'push',
    nowSeconds: clock.nowSeconds()
  })

  // Simulate crash mid-dispatch after lease is acquired
  let calls = 0
  await assert.rejects(
    () =>
      processDueDeliveries(db, {
        nowSeconds: clock.nowSeconds(),
        leaseSeconds: 30,
        isEligible: async () => true,
        send: async () => {
          calls++
          throw new Error('WORKER_CRASH_SIMULATED')
        }
      }),
    /WORKER_CRASH_SIMULATED/
  )
  assert.equal(calls, 1)

  // Before lease expires, a second consumer does NOT double-send
  const earlySweep = await processDueDeliveries(db, {
    nowSeconds: clock.nowSeconds() + 10,
    leaseSeconds: 30,
    isEligible: async () => true,
    send: async () => ({ status: 200, providerRef: 'fcm-should-not-run' })
  })
  assert.equal(earlySweep.claimed, 0)

  // After lease expires, sweep reclaims and dispatches exactly once
  clock.advanceSeconds(31)
  const recovered = await processDueDeliveries(db, {
    nowSeconds: clock.nowSeconds(),
    leaseSeconds: 30,
    isEligible: async () => true,
    send: async () => {
      calls++
      return { status: 202, providerRef: 'fcm-msg-1' }
    }
  })
  assert.equal(recovered.accepted, 1)
  assert.equal(calls, 2)

  // Signed unsubscribe token suppresses subsequent email deliveries
  const secret = 'test-unsubscribe-secret-32-bytes-ok'
  const unsubToken = await createUnsubscribeToken('member@example.invalid', secret, clock.nowSeconds() + 3600)
  const verifiedEmail = await verifyUnsubscribeToken(unsubToken, secret, clock.nowSeconds())
  assert.equal(verifiedEmail, 'member@example.invalid')
  await applyEmailUnsubscribe(db, verifiedEmail, 'user_opt_out', clock.nowSeconds())

  await enqueueOutboxDelivery(db, {
    eventId: 'evt-2',
    eventType: 'chore.reminder',
    resourceRef: 'job-2',
    resourceVersion: 1,
    destinationKey: 'email:member@example.invalid',
    channel: 'email',
    nowSeconds: clock.nowSeconds()
  })

  let emailSent = 0
  const suppressedRun = await processDueDeliveries(db, {
    nowSeconds: clock.nowSeconds(),
    leaseSeconds: 30,
    isEligible: async () => true,
    emailForDestination: () => 'member@example.invalid',
    send: async () => {
      emailSent++
      return { status: 202, providerRef: 'resend-nope' }
    }
  })
  assert.equal(suppressedRun.suppressed, 1)
  assert.equal(emailSent, 0)

  // Provider 503 outage retries up to maxAttempts then dead-letters
  await enqueueOutboxDelivery(db, {
    eventId: 'evt-3',
    eventType: 'chore.reminder',
    resourceRef: 'job-3',
    resourceVersion: 1,
    destinationKey: 'push:dev-2',
    channel: 'push',
    nowSeconds: clock.nowSeconds()
  })
  for (let i = 0; i < 3; i++) {
    await processDueDeliveries(db, {
      nowSeconds: clock.nowSeconds(),
      leaseSeconds: 30,
      maxAttempts: 3,
      isEligible: async () => true,
      send: async () => ({ status: 503, errorCode: 'PROVIDER_503' })
    })
    clock.advanceSeconds(600)
  }
  const dlqRow = sqlite.prepare("SELECT state, attempt FROM event_deliveries WHERE event_id = 'evt-3'").get()
  assert.equal(dlqRow.state, 'dead_letter')
  assert.equal(dlqRow.attempt, 3)

  // Restore reconciliation flags ambiguous deliveries and reconciles R2 object presence
  sqlite
    .prepare("UPDATE event_deliveries SET state = 'ambiguous' WHERE event_id = 'evt-1'")
    .run()
  const report = await reconcileAfterRestore(db, {
    resolveAmbiguous: async () => 'accepted',
    objectExists: async () => true
  })
  assert.equal(report.reconciledAmbiguous, 1)
})

test('Spike D (G4): R2 private file validation rejects spoofed content types and enforces size bounds', async () => {
  const { validateUploadPayload, buildPrivateObjectKey } = await filesPromise

  // Valid 1x1 PNG header
  const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00])
  const ok = await validateUploadPayload(validPng.buffer, 'image/png', 4096)
  assert.equal(ok.valid, true)
  assert.match(ok.sha256Hex, /^[a-f0-9]{64}$/)

  // HTML payload claiming to be PNG is rejected
  const spoofed = new TextEncoder().encode('<html><script>alert(1)</script></html>')
  const badMagic = await validateUploadPayload(spoofed.buffer, 'image/png', 4096)
  assert.equal(badMagic.valid, false)
  assert.equal(badMagic.code, 'INVALID_FILE_SIGNATURE')

  // Unsupported MIME type rejected
  const badType = await validateUploadPayload(validPng.buffer, 'image/svg+xml', 4096)
  assert.equal(badType.valid, false)
  assert.equal(badType.code, 'UNSUPPORTED_CONTENT_TYPE')

  // Oversized rejected
  const oversized = await validateUploadPayload(new Uint8Array(5000).buffer, 'application/pdf', 4096)
  assert.equal(oversized.valid, false)
  assert.equal(oversized.code, 'FILE_TOO_LARGE')

  // Opaque server-generated key never accepts client filename traversal
  const key = buildPrivateObjectKey('flat', 'flat_alpha')
  assert.ok(key.startsWith('files/flat/flat_alpha/'))
  assert.ok(!key.includes('..'))
})
