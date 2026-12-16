import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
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
} from '../src/product/household-lifecycle.ts'
import { approveJoinRequest, createHousehold, issueInvitation, requestAdmission } from '../src/product/households.ts'

function adapter(db) {
  return {
    prepare(sql) {
      const statement = db.prepare(sql)
      let values = []
      return {
        bind(...args) { values = args; return this },
        first() { return statement.get(...values) ?? null },
        all() { return { results: statement.all(...values) } },
        run() { return { meta: statement.run(...values) } },
        execute() { return statement.columns().length ? { results: statement.all(...values) } : { meta: statement.run(...values) } }
      }
    },
    batch(statements) {
      db.exec('BEGIN')
      try {
        const result = statements.map((statement) => statement.execute())
        db.exec('COMMIT')
        return result
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    }
  }
}

test('household creation is atomic and retries preserve the original intent', async (t) => {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  sqlite.exec(readFileSync('src/db/product-migrations/0001_bootstrap.sql', 'utf8'))
  sqlite.exec(readFileSync('src/db/product-migrations/0002_households.sql', 'utf8'))
  sqlite.exec(readFileSync('src/db/product-migrations/0003_household_capacity.sql', 'utf8'))
  sqlite.exec("INSERT INTO app_users (id, clerk_subject, created_at, updated_at) VALUES ('a', 'sub_a', 1, 1)")
  const db = adapter(sqlite)
  const key = 'intent_1234567890'
  const first = await createHousehold(db, 'a', key, { name: ' Home ', timeZone: 'UTC' }, 1)
  assert.equal(first.status, 'ok')
  assert.deepEqual(await createHousehold(db, 'a', key, { name: 'Home', timeZone: 'UTC' }, 2), first)
  assert.equal((await createHousehold(db, 'a', key, { name: 'Elsewhere', timeZone: 'UTC' }, 2)).status, 'conflict')
  assert.equal((await createHousehold(db, 'a', 'another_key_12345', { name: 'Home', timeZone: 'bad-zone' }, 2)).status, 'invalid')
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM households').get().n, 1)
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM household_memberships WHERE role = 'owner'").get().n, 1)
})

test('household migration enforces scoped ownership and unique active admission', (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(readFileSync('src/db/product-migrations/0001_bootstrap.sql', 'utf8'))
  db.exec(readFileSync('src/db/product-migrations/0002_households.sql', 'utf8'))
  db.exec(readFileSync('src/db/product-migrations/0003_household_capacity.sql', 'utf8'))
  db.exec(`
    INSERT INTO app_users (id, clerk_subject, created_at, updated_at)
    VALUES ('a', 'sub_a', 1, 1), ('b', 'sub_b', 1, 1);
    BEGIN;
    INSERT INTO households (id, name, time_zone, owner_membership_id, created_at)
    VALUES ('h', 'Home', 'Europe/London', 'm', 1);
    INSERT INTO household_memberships (id, household_id, user_id, role, joined_at)
    VALUES ('m', 'h', 'a', 'owner', 1);
    COMMIT;
    INSERT INTO household_invites (id, household_id, kind, digest, generation, created_by, created_at)
    VALUES ('i', 'h', 'code', 'digest', 1, 'a', 1);
    INSERT INTO household_join_requests (id, household_id, invite_id, applicant_id, created_at)
    VALUES ('r', 'h', 'i', 'b', 1);
  `)
  assert.throws(() => db.exec(`
    INSERT INTO household_join_requests (id, household_id, invite_id, applicant_id, created_at)
    VALUES ('r2', 'h', 'i', 'b', 1)
  `), /UNIQUE/)
  assert.throws(() => db.exec(`
    INSERT INTO household_memberships (id, household_id, user_id, role, joined_at)
    VALUES ('m2', 'h', 'a', 'member', 1)
  `), /UNIQUE/)
  db.exec('BEGIN')
  db.exec(`INSERT INTO households (id, name, time_zone, owner_membership_id, created_at)
    VALUES ('other', 'Other', 'UTC', 'm', 1)`)
  assert.throws(() => db.exec('COMMIT'), /FOREIGN KEY/)
  db.exec('ROLLBACK')
})

test('approval requires a current reviewer, valid invitation and eligible applicant', async (t) => {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  sqlite.exec(readFileSync('src/db/product-migrations/0001_bootstrap.sql', 'utf8'))
  sqlite.exec(readFileSync('src/db/product-migrations/0002_households.sql', 'utf8'))
  sqlite.exec(readFileSync('src/db/product-migrations/0003_household_capacity.sql', 'utf8'))
  sqlite.exec(`
    INSERT INTO app_users (id, clerk_subject, created_at, updated_at)
    VALUES ('a', 'sub_a', 1, 1), ('b', 'sub_b', 1, 1), ('c', 'sub_c', 1, 1);
    BEGIN;
    INSERT INTO households (id, name, time_zone, owner_membership_id, created_at)
      VALUES ('h', 'Home', 'UTC', 'm', 1);
    INSERT INTO household_memberships (id, household_id, user_id, role, joined_at)
      VALUES ('m', 'h', 'a', 'owner', 1);
    COMMIT;
    INSERT INTO household_invites (id, household_id, kind, digest, generation, created_by, created_at, expires_at)
      VALUES ('i', 'h', 'link', 'digest', 1, 'a', 1, 100);
    INSERT INTO household_join_requests (id, household_id, invite_id, applicant_id, created_at)
      VALUES ('r', 'h', 'i', 'b', 1);
    UPDATE households SET member_limit = 2 WHERE id = 'h';
  `)
  const db = adapter(sqlite)
  assert.equal(await approveJoinRequest(db, 'c', 'h', 'r', 2), 'unavailable')
  assert.equal(await approveJoinRequest(db, 'b', 'h', 'r', 2), 'unavailable')
  sqlite.exec("INSERT INTO household_applicant_blocks (household_id, user_id, created_at) VALUES ('h', 'b', 1)")
  assert.equal(await approveJoinRequest(db, 'a', 'h', 'r', 2), 'unavailable')
  sqlite.exec('DELETE FROM household_applicant_blocks')
  assert.equal(await approveJoinRequest(db, 'a', 'h', 'r', 100), 'unavailable')
  sqlite.exec("INSERT INTO household_memberships (id, household_id, user_id, role, joined_at) VALUES ('c_member', 'h', 'c', 'member', 1)")
  assert.equal(await approveJoinRequest(db, 'a', 'h', 'r', 2), 'unavailable')
  sqlite.exec("DELETE FROM household_memberships WHERE id = 'c_member'")
  assert.equal(await approveJoinRequest(db, 'a', 'h', 'r', 2), 'approved')
  assert.equal(await approveJoinRequest(db, 'a', 'h', 'r', 2), 'unavailable')
  assert.equal(sqlite.prepare("SELECT state FROM household_join_requests WHERE id = 'r'").get().state, 'approved')
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM household_memberships WHERE household_id = 'h' AND user_id = 'b' AND ended_at IS NULL").get().n, 1)
})

test('owner issues an expiring invitation and a recipient only creates a pending request', async (t) => {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  for (const file of ['0001_bootstrap.sql', '0002_households.sql', '0003_household_capacity.sql']) {
    sqlite.exec(readFileSync(`src/db/product-migrations/${file}`, 'utf8'))
  }
  sqlite.exec(`INSERT INTO app_users (id, clerk_subject, created_at, updated_at) VALUES ('a', 'sub_a', 1, 1), ('b', 'sub_b', 1, 1);
    BEGIN;
    INSERT INTO households (id, name, time_zone, owner_membership_id, created_at) VALUES ('h', 'Home', 'UTC', 'm', 1);
    INSERT INTO household_memberships (id, household_id, user_id, role, joined_at) VALUES ('m', 'h', 'a', 'owner', 1);
    COMMIT;`)
  const db = adapter(sqlite)
  const input = { householdId: 'h', token: 'a'.repeat(64), expiresAt: 1000, memberLimit: 2 }
  assert.equal(await issueInvitation(db, 'b', input, 1), 'unavailable')
  assert.equal(await issueInvitation(db, 'a', input, 1), 'ok')
  assert.equal(await issueInvitation(db, 'a', input, 1), 'ok')
  assert.equal(await requestAdmission(db, 'b', input.token, 2), 'pending')
  assert.equal(await requestAdmission(db, 'b', input.token, 2), 'pending')
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM household_memberships WHERE user_id = 'b'").get().n, 0)
  assert.equal(await requestAdmission(db, 'b', input.token, 1000), 'unavailable')
})

function setupLifecycleDb(t) {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  for (const file of ['0001_bootstrap.sql', '0002_households.sql', '0003_household_capacity.sql', '0004_household_lifecycle.sql']) {
    sqlite.exec(readFileSync(`src/db/product-migrations/${file}`, 'utf8'))
  }
  sqlite.exec(`
    INSERT INTO app_users (id, clerk_subject, created_at, updated_at)
    VALUES ('a', 'sub_a', 1, 1), ('b', 'sub_b', 1, 1), ('c', 'sub_c', 1, 1), ('d', 'sub_d', 1, 1);
    BEGIN;
    INSERT INTO households (id, name, time_zone, owner_membership_id, member_limit, created_at)
      VALUES ('h', 'Home', 'UTC', 'm_a', 10, 1);
    INSERT INTO household_memberships (id, household_id, user_id, role, joined_at)
      VALUES ('m_a', 'h', 'a', 'owner', 1),
             ('m_b', 'h', 'b', 'member', 2),
             ('m_c', 'h', 'c', 'member', 3);
    COMMIT;
  `)
  return { sqlite, db: adapter(sqlite) }
}

test('decline, cancel, invite revocation, and blocking enforce competing transitions', async (t) => {
  const { sqlite, db } = setupLifecycleDb(t)
  sqlite.exec("INSERT INTO app_users (id, clerk_subject, created_at, updated_at) VALUES ('e', 'sub_e', 1, 1)")
  const token1 = '1'.repeat(64)
  const token2 = '2'.repeat(64)
  assert.equal(await issueInvitation(db, 'a', { householdId: 'h', token: token1, expiresAt: 1000, memberLimit: 10 }, 1), 'ok')
  assert.equal(await issueInvitation(db, 'a', { householdId: 'h', token: token2, expiresAt: 1000, memberLimit: 10 }, 2), 'ok')

  const invites = await listInvitations(db, 'a', 'h', 3)
  assert.equal(invites.status, 'ok')
  assert.equal(invites.invitations.length, 2)
  assert.equal((await listInvitations(db, 'b', 'h', 3)).status, 'forbidden')

  // Applicant d requests with token1 and cancels own request
  assert.equal(await requestAdmission(db, 'd', token1, 4), 'pending')
  const dRequests = await listMyJoinRequests(db, 'd')
  assert.equal(dRequests.length, 1)
  assert.equal(dRequests[0].state, 'pending')
  assert.equal(await cancelMyJoinRequest(db, 'b', dRequests[0].id, 5), 'unavailable')
  assert.equal(await cancelMyJoinRequest(db, 'd', dRequests[0].id, 5), 'cancelled')
  assert.equal(await approveJoinRequest(db, 'a', 'h', dRequests[0].id, 6), 'unavailable')

  // Applicant d reapplies on token1, then token1 is revoked -> request invalidated, token2 still active
  assert.equal(await requestAdmission(db, 'd', token1, 7), 'pending')
  const invite1Row = sqlite.prepare("SELECT id FROM household_invites ORDER BY created_at ASC LIMIT 1").get()
  assert.equal(await revokeInvitation(db, 'b', 'h', invite1Row.id, 8), 'unavailable')
  assert.equal(await revokeInvitation(db, 'a', 'h', invite1Row.id, 8), 'revoked')
  assert.equal((await listInvitations(db, 'a', 'h', 9)).invitations.length, 1)
  assert.equal((await listMyJoinRequests(db, 'd'))[0].state, 'invalidated')
  assert.equal(await requestAdmission(db, 'd', token1, 9), 'unavailable')

  // Applicant e applies on token2, reviewer declines; then reapplies and is blocked -> unblocked
  assert.equal(await requestAdmission(db, 'e', token2, 10), 'pending')
  const eReq1 = (await listMyJoinRequests(db, 'e'))[0]
  assert.equal(await declineJoinRequest(db, 'b', 'h', eReq1.id, 11), 'unavailable')
  assert.equal(await declineJoinRequest(db, 'a', 'h', eReq1.id, 11), 'declined')
  assert.equal(await approveJoinRequest(db, 'a', 'h', eReq1.id, 12), 'unavailable')

  assert.equal(await requestAdmission(db, 'e', token2, 13), 'pending')
  assert.equal(await blockApplicant(db, 'a', 'h', 'e', 14), 'blocked')
  assert.equal((await listMyJoinRequests(db, 'e'))[0].state, 'invalidated')
  assert.equal(await requestAdmission(db, 'e', token2, 15), 'unavailable')
  assert.equal((await listBlockedApplicants(db, 'a', 'h')).blocks.length, 1)
  assert.equal(await unblockApplicant(db, 'a', 'h', 'e'), 'unblocked')
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM household_memberships WHERE user_id = 'e'").get().n, 0)
})

test('settings, role changes, member removal, ownership transfer, leave, and close enforce B1 rules', async (t) => {
  const { sqlite, db } = setupLifecycleDb(t)

  // Settings update with version check
  const overview1 = await getHouseholdOverview(db, 'b', 'h')
  assert.equal(overview1.status, 'ok')
  assert.equal((await updateHouseholdSettings(db, 'b', { householdId: 'h', name: 'Nope', timeZone: 'UTC', expectedVersion: 1 })).status, 'forbidden')
  const updatedSettings = await updateHouseholdSettings(db, 'a', { householdId: 'h', name: 'Flat 42', timeZone: 'Asia/Kolkata', expectedVersion: 1 })
  assert.equal(updatedSettings.status, 'ok')
  assert.equal((await updateHouseholdSettings(db, 'a', { householdId: 'h', name: 'Stale', timeZone: 'UTC', expectedVersion: 1 })).status, 'conflict')

  // Promote b to admin; only owner can promote/demote; admin cannot remove another admin or owner
  assert.equal(await setMemberRole(db, 'b', 'h', 'm_c', 'admin', 10), 'unavailable')
  assert.equal(await setMemberRole(db, 'a', 'h', 'm_b', 'admin', 10), 'updated')
  assert.equal(await setMemberRole(db, 'a', 'h', 'm_c', 'admin', 11), 'updated')
  assert.equal(await removeMember(db, 'b', 'h', 'm_c', 12), 'unavailable')
  assert.equal(await removeMember(db, 'a', 'h', 'm_c', 12), 'unavailable')

  // Demote c to member, then admin b removes c -> c immediately loses overview access
  assert.equal(await setMemberRole(db, 'a', 'h', 'm_c', 'member', 13), 'updated')
  assert.equal(await removeMember(db, 'b', 'h', 'm_c', 14), 'removed')
  assert.equal((await getHouseholdOverview(db, 'c', 'h')).status, 'forbidden')

  // Owner cannot leave while another member exists
  assert.equal(await leaveHousehold(db, 'a', 'h', 15), 'owner_must_transfer')

  // Ownership offer -> decline -> new offer -> accept atomically swaps owner & demotes old owner
  const offer1 = await offerOwnership(db, 'a', 'h', 'm_b', 16)
  assert.equal(offer1.status, 'offered')
  assert.equal(await declineOwnershipOffer(db, 'a', 'h', offer1.offerId, 17), 'unavailable')
  assert.equal(await declineOwnershipOffer(db, 'b', 'h', offer1.offerId, 17), 'declined')
  const offer2 = await offerOwnership(db, 'a', 'h', 'm_b', 18)
  assert.equal(offer2.status, 'offered')
  const offer3 = await offerOwnership(db, 'a', 'h', 'm_b', 19)
  assert.equal(offer3.status, 'offered')
  assert.equal(await cancelOwnershipOffer(db, 'b', 'h', offer3.offerId, 20), 'unavailable')
  assert.equal(await acceptOwnershipOffer(db, 'a', 'h', offer3.offerId, 20), 'unavailable')
  assert.equal(await acceptOwnershipOffer(db, 'b', 'h', offer3.offerId, 20), 'accepted')

  const postTransfer = await getHouseholdOverview(db, 'b', 'h')
  assert.equal(postTransfer.status, 'ok')
  assert.equal(postTransfer.overview.role, 'owner')
  assert.equal((await getHouseholdOverview(db, 'a', 'h')).overview.role, 'member')

  // Former owner (now member) can leave; remaining sole owner must close rather than leave
  assert.equal(await leaveHousehold(db, 'a', 'h', 21), 'left')
  assert.equal((await getHouseholdOverview(db, 'a', 'h')).status, 'forbidden')
  assert.equal(await leaveHousehold(db, 'b', 'h', 22), 'last_member_must_close')

  // Owner closes household -> ends memberships and marks closed
  assert.equal(await closeHousehold(db, 'b', 'h', 23), 'closed')
  assert.equal((await getHouseholdOverview(db, 'b', 'h')).status, 'forbidden')
  assert.equal(sqlite.prepare("SELECT state FROM households WHERE id = 'h'").get().state, 'closed')
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM household_memberships WHERE household_id = 'h' AND ended_at IS NULL").get().n, 0)
})
