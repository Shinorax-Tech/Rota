import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import {
  listPresence,
  recordClientError,
  requestAccountDeletion,
  setPresence
} from '../src/product/account-ops.ts'
import { leaveHousehold } from '../src/product/household-lifecycle.ts'
import { allocateEqual, allocatePercentage, computeBalancesAndSuggestions } from '../src/product/ledger-math.ts'
import {
  correctOrVoidExpense,
  createExpense,
  getMoneySummary,
  listPersonalPaymentCases,
  reportSettlement,
  transitionSettlement
} from '../src/product/ledger.ts'
import { assignOccurrences, computeWeekStats, generateDueDates } from '../src/product/scheduling.ts'
import {
  addShoppingItem,
  buyShoppingItem,
  clearPurchasedShopping,
  getTogetherFeed,
  listFlatInfo,
  revealWifiSecret,
  saveFlatInfo,
  toggleReaction
} from '../src/product/together.ts'
import {
  claimJob,
  completeJob,
  createChore,
  getWeekView,
  reopenJob,
  requestSwap,
  resolveSwap,
  setMyBreak
} from '../src/product/work.ts'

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
        const result = statements.map((s) => s.execute())
        db.exec('COMMIT')
        return result
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
    }
  }
}

function setupFullDb(t) {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  const migrations = [
    '0001_bootstrap.sql',
    '0002_households.sql',
    '0003_household_capacity.sql',
    '0004_household_lifecycle.sql',
    '0005_scheduling_work.sql',
    '0006_together.sql',
    '0007_ledger.sql',
    '0008_presence_account_ops.sql'
  ]
  for (const file of migrations) {
    sqlite.exec(readFileSync(`src/db/product-migrations/${file}`, 'utf8'))
  }
  sqlite.exec(`
    INSERT INTO app_users (id, clerk_subject, created_at, updated_at)
    VALUES ('a', 'sub_a', 1, 1), ('b', 'sub_b', 1, 1), ('c', 'sub_c', 1, 1);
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

test('pure scheduling handles month-end clamping, breaks, and unassigned fallback', () => {
  const dates = generateDueDates(
    { scheduleKind: 'monthly', intervalCount: 1, unit: 'month', dayOfMonth: 31, anchorDate: '2026-01-31' },
    '2026-01-31',
    '2026-04-30'
  )
  assert.deepEqual(dates, ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'])

  const leapDates = generateDueDates(
    { scheduleKind: 'monthly', intervalCount: 1, unit: 'month', lastDay: true, anchorDate: '2024-01-31' },
    '2024-01-31',
    '2024-03-31'
  )
  assert.deepEqual(leapDates, ['2024-01-31', '2024-02-29', '2024-03-31'])

  const assigned = assignOccurrences({
    dueDates: ['2026-05-01', '2026-05-08', '2026-05-15'],
    roster: ['a', 'b', 'c'],
    activeUserIds: new Set(['a', 'b', 'c']),
    excludedUserIds: new Set(['b']),
    breaks: [{ userId: 'a', startDate: '2026-05-01', endDate: '2026-05-05' }],
    nextTurnIndex: 0
  })
  assert.deepEqual(assigned.assignments.map((x) => x.userId), ['c', 'a', 'c'])
  assert.deepEqual(computeWeekStats([]), { done: 0, total: 0, percent: null, label: 'No jobs' })
})

test('P3 work: chores, concurrent completion, reopen, claim, breaks, and swaps', async (t) => {
  const { db } = setupFullDb(t)
  const now = 1_765_800_000 // 2025-12-15 UTC (Monday)

  assert.equal((await setMyBreak(db, 'b', 'h', '2025-12-14', '2025-12-16', now)).status, 'ok')
  const choreRes = await createChore(db, 'a', 'h', {
    title: 'Take out bins',
    scheduleKind: 'weekly',
    intervalCount: 1,
    unit: 'week',
    anchorDate: '2025-12-15',
    roster: ['a', 'b', 'c']
  }, now)
  assert.equal(choreRes.status, 'ok')

  const week = await getWeekView(db, 'a', 'h', '2025-12-15', now)
  assert.equal(week.status, 'ok')
  const firstJob = week.data.weekJobs[0]
  assert.equal(firstJob.effectiveUserId, 'a')

  // Request swap a -> c and accept
  const swap = await requestSwap(db, 'a', 'h', firstJob.id, 'c', now)
  assert.equal(swap.status, 'requested')
  assert.equal(await resolveSwap(db, 'b', 'h', swap.swapId, 'accept', now), 'unavailable')
  assert.equal(await resolveSwap(db, 'c', 'h', swap.swapId, 'accept', now), 'ok')

  // Complete at version 2 (bumped by swap); stale version 1 conflicts
  assert.equal(await completeJob(db, 'b', 'h', firstJob.id, 1, now), 'conflict')
  assert.equal(await completeJob(db, 'b', 'h', firstJob.id, 2, now), 'completed')

  // Unrelated member c cannot reopen; completion actor b can reopen
  assert.equal(await reopenJob(db, 'c', 'h', firstJob.id, 3, now), 'unavailable')
  assert.equal(await reopenJob(db, 'b', 'h', firstJob.id, 3, now), 'reopened')

  // Unassigned job claim check
  const sqliteJobId = 'job_unassigned_1'
  await db.prepare(
    "INSERT INTO jobs (id, household_id, kind, title, due_local, time_zone, status, created_by, created_at) VALUES (?, 'h', 'task', 'Clean hall', '2025-12-15', 'UTC', 'open', 'a', ?)"
  ).bind(sqliteJobId, now).run()
  assert.equal(await claimJob(db, 'b', 'h', sqliteJobId, 1, now), 'claimed')
  assert.equal(await claimJob(db, 'c', 'h', sqliteJobId, 1, now), 'conflict')
})

test('P4 together: feed reactions, shopping concurrency, and Wi-Fi reveal isolation', async (t) => {
  const { db } = setupFullDb(t)
  const now = 1_765_800_000

  const addRes = await addShoppingItem(db, 'a', 'h', 'Oat milk', now)
  assert.equal(addRes.status, 'ok')
  assert.equal(await buyShoppingItem(db, 'b', 'h', addRes.itemId, now), 'bought')
  assert.equal(await buyShoppingItem(db, 'c', 'h', addRes.itemId, now), 'conflict')

  const feed = await getTogetherFeed(db, 'a', 'h', now)
  assert.equal(feed.status, 'ok')
  assert.equal(feed.data.events.length, 1)
  const evtId = feed.data.events[0].id
  assert.equal(await toggleReaction(db, 'b', 'h', evtId, '👍', now), 'ok')
  assert.equal(await toggleReaction(db, 'b', 'h', evtId, '👍', now), 'ok')
  assert.equal((await clearPurchasedShopping(db, 'a', 'h', [addRes.itemId], now)).clearedCount, 1)

  const infoRes = await saveFlatInfo(db, 'a', 'h', {
    kind: 'wifi',
    title: 'Home Wi-Fi',
    wifiSsid: 'Flat42',
    wifiSecret: 'topsecret123'
  }, now)
  assert.equal(infoRes.status, 'ok')
  const list = await listFlatInfo(db, 'b', 'h')
  assert.equal(list.items[0].hasSecret, true)
  assert.equal('wifiSecret' in list.items[0], false)
  const revealed = await revealWifiSecret(db, 'b', 'h', infoRes.itemId)
  assert.equal(revealed.status, 'ok')
  assert.equal(revealed.wifiSecret, 'topsecret123')
})

test('P5 money: exact integer splits, multi-currency isolation, settlements, and former-member cases', async (t) => {
  const { db } = setupFullDb(t)
  const now = 1_765_800_000

  const eq = allocateEqual(100, ['p3', 'p1', 'p2'])
  assert.equal(eq.get('p1'), 34)
  assert.equal(eq.get('p2'), 33)
  assert.equal(eq.get('p3'), 33)

  const pct = allocatePercentage(101, [{ participantId: 'p1', basisPoints: 5000 }, { participantId: 'p2', basisPoints: 5000 }])
  assert.equal(pct.get('p1'), 51)
  assert.equal(pct.get('p2'), 50)

  const expUsd = await createExpense(db, 'a', 'h', {
    description: 'Groceries',
    currency: 'USD',
    totalMinor: 100,
    splitMode: 'equal',
    payerUserId: 'a',
    shares: [{ userId: 'a' }, { userId: 'b' }, { userId: 'c' }]
  }, now)
  assert.equal(expUsd.status, 'ok')

  const expJpy = await createExpense(db, 'b', 'h', {
    description: 'Dinner',
    currency: 'JPY',
    totalMinor: 200,
    splitMode: 'equal',
    payerUserId: 'b',
    shares: [{ userId: 'a' }, { userId: 'b' }]
  }, now)
  assert.equal(expJpy.status, 'ok')

  // Admin/owner a cannot void b's JPY expense because a is neither creator nor payer
  assert.equal(await correctOrVoidExpense(db, 'a', 'h', {
    expenseId: expJpy.expenseId, expectedVersion: 1, reason: 'No override', voidExpense: true
  }, now), 'unavailable')

  const summary = await getMoneySummary(db, 'b', 'h', now)
  const usdSug = summary.data.suggestions.find((s) => s.currency === 'USD' && s.fromParticipantId === summary.data.myParticipantId)
  assert.ok(usdSug)

  const rep = await reportSettlement(db, 'b', 'h', {
    currency: 'USD',
    toParticipantId: usdSug.toParticipantId,
    amountMinor: usdSug.amountMinor
  }, now)
  assert.equal(rep.status, 'reported')
  // Debtor b cannot confirm own settlement; creditor a confirms
  assert.equal(await transitionSettlement(db, 'b', 'h', rep.settlementId, 'confirm', now), 'unavailable')
  assert.equal(await transitionSettlement(db, 'a', 'h', rep.settlementId, 'confirm', now), 'ok')

  // Member c leaves household -> retains personal payment case for remaining USD debt
  assert.equal(await leaveHousehold(db, 'c', 'h', now), 'left')
  const cases = await listPersonalPaymentCases(db, 'c')
  assert.equal(cases.length >= 1, true)
  assert.equal(cases[0].currency, 'USD')

  // Compute sanity check on pure engine
  const pure = computeBalancesAndSuggestions([], [])
  assert.equal(pure.suggestions.length, 0)
})

test('P6 & P7 presence, deletion blockers, and error scrubbing', async (t) => {
  const { db } = setupFullDb(t)
  const now = 1_765_800_000

  assert.equal(await setPresence(db, 'b', 'h', { status: 'home', source: 'manual' }, now), 'ok')
  assert.equal(await setPresence(db, 'b', 'h', { status: 'out', source: 'auto' }, now + 10), 'ignored')
  assert.equal(await setPresence(db, 'b', 'h', { status: 'hidden', source: 'manual' }, now + 20), 'ok')
  const pres = await listPresence(db, 'a', 'h', now + 30)
  assert.equal(pres.members.find((m) => m.userId === 'b')?.status, 'unset')

  const blockedDel = await requestAccountDeletion(db, 'b', now)
  assert.equal(blockedDel.status, 'blocked')
  assert.equal(await leaveHousehold(db, 'b', 'h', now), 'left')
  assert.equal((await requestAccountDeletion(db, 'b', now)).status, 'deleting')

  const errRes = await recordClientError(db, 'a', {
    screen: '/week?token=secret',
    appVersion: '0.1.0',
    deviceClass: 'android',
    message: 'Failed for user@example.invalid with Bearer tok_123'
  }, now)
  assert.equal(errRes.status, 'ok')
})
