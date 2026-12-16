import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createUnsubscribeToken } from '../src/product/outbox.ts'
import { failingInvariantBatchRollsBack, guardedConditionalWrite, initSpikeSchema } from '../src/product/d1-spike.ts'

test('workerd product runtime: bootstrap migration, operator MFA/audit, unsubscribe, and D1 conditional batch', { timeout: 30000 }, async (t) => {
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const jwk = { ...(await exportJWK(publicKey)), kid: 'workerd-k1', alg: 'RS256', use: 'sig' }

  const script = (
    await build({
      entryPoints: ['src/product/index.ts'],
      bundle: true,
      write: false,
      platform: 'browser',
      format: 'esm',
      external: ['node:*', 'cloudflare:*']
    })
  ).outputFiles[0].text

  const origin = 'https://admin.staging.rota.invalid'
  const issuer = 'https://clerk.staging.rota.invalid'
  const audience = 'rota-api-staging'
  const unsubSecret = 'workerd-unsub-secret-000000000000001'

  const options = await convertV4MiniflareOptions({
    modules: true,
    script,
    compatibilityDate: '2026-01-01',
    compatibilityFlags: ['nodejs_compat'],
    bindings: {
      ENVIRONMENT: 'staging',
      REGISTRATION_OPEN: 'false',
      ALLOWED_ORIGIN: origin,
      CLERK_ISSUER: issuer,
      CLERK_AUDIENCE: audience,
      CLERK_JWKS_URL: 'https://jwks.local/jwks.json',
      UNSUBSCRIBE_SIGNING_SECRET: unsubSecret
    },
    d1Databases: ['DB'],
    r2Buckets: ['FILES'],
    durableObjects: { ROOMS: { className: 'ProductFlatRoom', useSQLite: true } },
    outboundService: async (req) => {
      if (req.url === 'https://jwks.local/jwks.json') {
        return Response.json({ keys: [jwk] })
      }
      return new Response('blocked', { status: 403 })
    }
  })

  const mf = new Miniflare(options)
  t.after(() => mf.dispose())
  const db = await mf.getD1Database('DB')

  for (const file of [
    '0001_bootstrap.sql',
    '0002_households.sql',
    '0003_household_capacity.sql',
    '0004_household_lifecycle.sql',
    '0005_scheduling_work.sql',
    '0006_together.sql',
    '0007_ledger.sql',
    '0008_presence_account_ops.sql'
  ]) {
    const sqlText = readFileSync(`src/db/product-migrations/${file}`, 'utf8')
    for (const sql of sqlText.split(';').filter((s) => s.trim())) {
      await db.prepare(sql).run()
    }
  }

  // Health and config keep registration closed
  const healthRes = await mf.dispatchFetch(`${origin}/api/v1/health`)
  assert.equal(healthRes.status, 200)
  assert.deepEqual(await healthRes.json(), { ok: true, environment: 'staging', registrationOpen: false })

  const cfgRes = await mf.dispatchFetch(`${origin}/api/v1/config`)
  assert.equal(cfgRes.status, 200)
  assert.deepEqual(await cfgRes.json(), { minSupportedBuild: 1, maintenance: false, registrationOpen: false })

  // Probe routes are absent in product Worker
  const probeRouteRes = await mf.dispatchFetch(`${origin}/api/v1/admin/probe`)
  assert.equal(probeRouteRes.status, 404)

  // Operator access requires platform_operators + recent MFA
  const now = Math.floor(Date.now() / 1000)
  await db
    .prepare("INSERT INTO app_users (id, clerk_subject, state, profile_version, created_at, updated_at) VALUES ('usr_op', 'sub_op', 'active', 1, ?, ?)")
    .bind(now, now)
    .run()
  await db.batch([
    db.prepare("INSERT INTO households (id, name, time_zone, owner_membership_id, created_at) VALUES ('h_runtime', 'Home', 'UTC', 'm_runtime', ?)").bind(now),
    db.prepare("INSERT INTO household_memberships (id, household_id, user_id, role, joined_at) VALUES ('m_runtime', 'h_runtime', 'usr_op', 'owner', ?)").bind(now)
  ])
  const owner = await db.prepare("SELECT owner_membership_id FROM households WHERE id = 'h_runtime'").first()
  assert.equal(owner.owner_membership_id, 'm_runtime')
  await db
    .prepare("INSERT INTO platform_operators (user_id, scope, state, granted_at) VALUES ('usr_op', 'ops:read', 'active', ?)")
    .bind(now)
    .run()

  const opToken = await new SignJWT({
    sub: 'sub_op',
    sid: 'sid_op',
    iss: issuer,
    aud: audience,
    azp: origin,
    fva: [0, 1]
  })
    .setProtectedHeader({ alg: 'RS256', kid: 'workerd-k1' })
    .setIssuedAt(now)
    .setExpirationTime(now + 120)
    .sign(privateKey)

  const bootstrapRes = await mf.dispatchFetch(`${origin}/api/v1/me/bootstrap`, {
    headers: { authorization: `Bearer ${opToken}` }
  })
  assert.equal(bootstrapRes.status, 200)
  assert.deepEqual(await bootstrapRes.json(), { userId: 'usr_op', households: [{ id: 'h_runtime', name: 'Home', role: 'owner' }] })
  assert.equal((await mf.dispatchFetch(`${origin}/api/v1/me/bootstrap`)).status, 401)
  const createInit = {
    method: 'POST',
    headers: { authorization: `Bearer ${opToken}`, 'content-type': 'application/json', 'Idempotency-Key': 'test_intent_123456' },
    body: JSON.stringify({ name: 'Test home', timeZone: 'UTC' })
  }
  const created = await mf.dispatchFetch(`${origin}/api/v1/households`, createInit)
  assert.equal(created.status, 200)
  const createdBody = await created.json()
  const retry = await mf.dispatchFetch(`${origin}/api/v1/households`, createInit)
  assert.equal(retry.status, 200)
  assert.deepEqual(await retry.json(), createdBody)
  assert.equal((await mf.dispatchFetch(`${origin}/api/v1/households`, {
    ...createInit, body: JSON.stringify({ name: 'Different', timeZone: 'UTC' })
  })).status, 409)

  const inviteToken = 'a'.repeat(64)
  const applicantToken = await new SignJWT({ sub: 'sub_applicant', sid: 'sid_applicant', iss: issuer, aud: audience, azp: origin })
    .setProtectedHeader({ alg: 'RS256', kid: 'workerd-k1' })
    .setIssuedAt(now).setExpirationTime(now + 120).sign(privateKey)
  const post = (path, token, body) => mf.dispatchFetch(`${origin}${path}`, {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body)
  })
  assert.equal((await post('/api/v1/invitations', opToken, {
    householdId: createdBody.householdId, token: inviteToken, expiresAt: now + 3600, memberLimit: 2
  })).status, 200)
  assert.equal((await post('/api/v1/join-requests', applicantToken, { token: inviteToken })).status, 200)
  const before = await mf.dispatchFetch(`${origin}/api/v1/me/bootstrap`, { headers: { authorization: `Bearer ${applicantToken}` } })
  assert.deepEqual((await before.json()).households, [])
  const listed = await post('/api/v1/join-requests/list', opToken, { householdId: createdBody.householdId })
  assert.equal(listed.status, 200)
  const requests = (await listed.json()).requests
  assert.equal(requests.length, 1)
  assert.equal((await post('/api/v1/join-requests/approve', applicantToken, { householdId: createdBody.householdId, requestId: requests[0].id })).status, 409)
  assert.equal((await post('/api/v1/join-requests/approve', opToken, { householdId: createdBody.householdId, requestId: requests[0].id })).status, 200)
  const after = await mf.dispatchFetch(`${origin}/api/v1/me/bootstrap`, { headers: { authorization: `Bearer ${applicantToken}` } })
  assert.deepEqual((await after.json()).households.map((h) => h.id), [createdBody.householdId])

  // Verify overview, member removal, and immediate loss of access in workerd runtime
  const overviewRes = await post('/api/v1/households/overview', opToken, { householdId: createdBody.householdId })
  assert.equal(overviewRes.status, 200)
  const overviewJson = await overviewRes.json()
  const applicantMembership = overviewJson.members.find((m) => m.role === 'member')
  assert.ok(applicantMembership)
  assert.equal((await post('/api/v1/households/members/remove', opToken, {
    householdId: createdBody.householdId,
    membershipId: applicantMembership.membershipId
  })).status, 200)
  assert.equal((await post('/api/v1/households/overview', applicantToken, { householdId: createdBody.householdId })).status, 403)
  const afterRemoval = await mf.dispatchFetch(`${origin}/api/v1/me/bootstrap`, { headers: { authorization: `Bearer ${applicantToken}` } })
  assert.deepEqual((await afterRemoval.json()).households, [])

  const opRes = await mf.dispatchFetch(`${origin}/api/v1/admin/summary`, {
    headers: { authorization: `Bearer ${opToken}` }
  })
  assert.equal(opRes.status, 200)
  const opJson = await opRes.json()
  assert.equal(opJson.authorized, true)
  assert.equal(opJson.scope, 'ops:read')

  // Revoke session in D1 -> same still-unexpired JWT is immediately rejected (401)
  await db
    .prepare("INSERT INTO session_revocations (sid, clerk_subject, revoked_at, expires_at) VALUES ('sid_op', 'sub_op', ?, ?)")
    .bind(now, now + 120)
    .run()
  const revokedRes = await mf.dispatchFetch(`${origin}/api/v1/admin/summary`, {
    headers: { authorization: `Bearer ${opToken}` }
  })
  assert.equal(revokedRes.status, 401)
  const revokedBootstrap = await mf.dispatchFetch(`${origin}/api/v1/me/bootstrap`, {
    headers: { authorization: `Bearer ${opToken}` }
  })
  assert.equal(revokedBootstrap.status, 401)

  // Signed email unsubscribe writes email_suppressions
  const unsubToken = await createUnsubscribeToken('member@example.invalid', unsubSecret, now + 600)
  const unsubRes = await mf.dispatchFetch(`${origin}/api/v1/me/email/unsubscribe`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: unsubToken })
  })
  assert.equal(unsubRes.status, 200)
  assert.deepEqual(await unsubRes.json(), { ok: true, suppressed: true })

  // Guarded D1 conditional write & CHECK rollback on real workerd D1
  await initSpikeSchema(db)
  await db.prepare("INSERT INTO guarded_resources (id, flat_id, version, value) VALUES ('r1', 'flat_alpha', 1, 'init')").run()
  const win = await guardedConditionalWrite(db, {
    id: 'r1',
    flatId: 'flat_alpha',
    expectedVersion: 1,
    nextValue: 'v2',
    eventId: 'evt-w1'
  })
  assert.equal(win.status, 'committed')
  const lose = await guardedConditionalWrite(db, {
    id: 'r1',
    flatId: 'flat_alpha',
    expectedVersion: 1,
    nextValue: 'stale',
    eventId: 'evt-w2'
  })
  assert.equal(lose.status, 'conflict')
  assert.equal(await failingInvariantBatchRollsBack(db, 'r1'), true)
})
