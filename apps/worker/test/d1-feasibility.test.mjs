import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'

const fixturesPromise = import('../../../packages/test-fixtures/src/index.ts')
const d1SpikePromise = import('../src/product/d1-spike.ts')

function makeD1Adapter(sqliteDb) {
  return {
    prepare(sql) {
      const query = sqliteDb.prepare(sql)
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
      sqliteDb.exec('BEGIN')
      try {
        const result = stmts.map((s) => s.execute())
        sqliteDb.exec('COMMIT')
        return result
      } catch (err) {
        sqliteDb.exec('ROLLBACK')
        throw err
      }
    }
  }
}

test('fixture pack exposes principals, time boundaries, currencies, and trusted clock', async () => {
  const {
    FIXTURE_PRINCIPALS,
    FIXTURE_FLATS,
    FIXTURE_TIME_BOUNDARIES,
    FIXTURE_CURRENCIES,
    TrustedClock
  } = await fixturesPromise

  assert.equal(FIXTURE_PRINCIPALS.A.roleInAlpha, 'owner')
  assert.equal(FIXTURE_PRINCIPALS.B.roleInAlpha, 'admin')
  assert.equal(FIXTURE_PRINCIPALS.C.ownsFlat, FIXTURE_FLATS.BETA.id)
  assert.equal(FIXTURE_PRINCIPALS.DELETED.state, 'deleted')
  assert.equal(FIXTURE_CURRENCIES.XJP.decimals, 0)
  assert.equal(FIXTURE_CURRENCIES.XEU.decimals, 2)
  assert.equal(FIXTURE_CURRENCIES.XKW.decimals, 3)
  assert.ok(FIXTURE_TIME_BOUNDARIES.berlinGapLocal.includes('2026-03-29'))

  const clock = new TrustedClock(1_765_800_000)
  assert.equal(clock.nowSeconds(), 1_765_800_000)
  clock.advanceSeconds(60)
  assert.equal(clock.nowSeconds(), 1_765_800_060)
})

test('concurrent guarded D1 conditional write commits exactly one winner and zero loser side effects', async (t) => {
  const { runConcurrent } = await fixturesPromise
  const { initSpikeSchema, guardedConditionalWrite, unguardedBatchPitfall } = await d1SpikePromise

  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  const db = makeD1Adapter(sqlite)
  await initSpikeSchema(db)

  await sqlite.exec("INSERT INTO guarded_resources (id, flat_id, version, value) VALUES ('r1', 'flat_alpha', 1, 'initial')")

  // Demonstrate why unguarded zero-row UPDATE does not abort subsequent statements
  const pitfallSideEffects = await unguardedBatchPitfall(db, 'r1', 999)
  assert.equal(pitfallSideEffects, true)
  await sqlite.exec('DELETE FROM guarded_outbox')

  // Guarded conditional batch under concurrency: only one caller at version 1 wins
  const [first, second] = await runConcurrent([
    () => guardedConditionalWrite(db, { id: 'r1', flatId: 'flat_alpha', expectedVersion: 1, nextValue: 'from-C', eventId: 'evt-C' }),
    () => guardedConditionalWrite(db, { id: 'r1', flatId: 'flat_alpha', expectedVersion: 1, nextValue: 'from-B', eventId: 'evt-B' })
  ])

  const winners = [first, second].filter((r) => r.status === 'committed')
  const conflicts = [first, second].filter((r) => r.status === 'conflict')
  assert.equal(winners.length, 1)
  assert.equal(conflicts.length, 1)

  const row = sqlite.prepare("SELECT version, value FROM guarded_resources WHERE id = 'r1'").get()
  assert.equal(row.version, 2)
  assert.equal(row.value, winners[0].value)

  const outboxCount = sqlite.prepare('SELECT count(*) AS n FROM guarded_outbox').get().n
  assert.equal(outboxCount, 1)

  const { failingInvariantBatchRollsBack } = await d1SpikePromise
  assert.equal(await failingInvariantBatchRollsBack(db, 'r1'), true)
})
