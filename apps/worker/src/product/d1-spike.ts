export interface D1LikeStatement {
  bind(...args: unknown[]): D1LikeStatement
  first<T = Record<string, unknown>>(): Promise<T | null> | T | null
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }> | { results: T[] }
  run(): Promise<{ meta: { changes?: number } }> | { meta: { changes?: number } }
}

export interface D1LikeDatabase {
  prepare(sql: string): D1LikeStatement
  batch(statements: D1LikeStatement[]): Promise<unknown[]> | unknown[]
}

const SPIKE_DDL = [
  `CREATE TABLE IF NOT EXISTS guarded_resources (
    id TEXT PRIMARY KEY,
    flat_id TEXT NOT NULL,
    version INTEGER NOT NULL,
    value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS write_attempts (
    attempt_id TEXT PRIMARY KEY,
    resource_id TEXT NOT NULL,
    expected_version INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS guarded_outbox (
    id TEXT PRIMARY KEY,
    attempt_id TEXT NOT NULL UNIQUE REFERENCES write_attempts(attempt_id),
    resource_id TEXT NOT NULL,
    version INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS guarded_invariant_checks (
    id INTEGER PRIMARY KEY CHECK (id = 1)
  )`
]

export async function initSpikeSchema(db: D1LikeDatabase): Promise<void> {
  for (const ddl of SPIKE_DDL) {
    await db.prepare(ddl).run()
  }
}

/**
 * Demonstrates the D1 pitfall: a zero-row UPDATE in a batch does NOT abort
 * subsequent statements unless they are gated on the winning attempt or trigger.
 */
export async function unguardedBatchPitfall(
  db: D1LikeDatabase,
  resourceId: string,
  wrongVersion: number
): Promise<boolean> {
  const attemptId = crypto.randomUUID()
  await db.batch([
    db.prepare('UPDATE guarded_resources SET version = version + 1 WHERE id = ? AND version = ?').bind(resourceId, wrongVersion),
    db.prepare('INSERT INTO write_attempts(attempt_id, resource_id, expected_version) VALUES (?, ?, ?)').bind(attemptId, resourceId, wrongVersion),
    db.prepare('INSERT INTO guarded_outbox(id, attempt_id, resource_id, version) VALUES (?, ?, ?, ?)').bind(
      crypto.randomUUID(),
      attemptId,
      resourceId,
      wrongVersion + 1
    )
  ])
  const row = await db.prepare('SELECT count(*) AS n FROM guarded_outbox').first<{ n: number }>()
  return (row?.n ?? 0) > 0
}

export interface GuardedWriteInput {
  id: string
  flatId: string
  expectedVersion: number
  nextValue: string
  eventId: string
}

export async function guardedConditionalWrite(
  db: D1LikeDatabase,
  input: GuardedWriteInput
): Promise<{ status: 'committed'; version: number; value: string } | { status: 'conflict' }> {
  const attemptId = crypto.randomUUID()

  // Step 1: Insert attempt marker ONLY if resource exists in the expected flat and version.
  // Step 2: Update resource ONLY if the attempt marker was inserted and version still matches.
  // Step 3: Insert outbox row ONLY from the winning attempt marker.
  const [, , outboxResult] = (await db.batch([
    db
      .prepare(
        `INSERT INTO write_attempts(attempt_id, resource_id, expected_version)
         SELECT ?, id, version FROM guarded_resources
         WHERE id = ? AND flat_id = ? AND version = ?`
      )
      .bind(attemptId, input.id, input.flatId, input.expectedVersion),
    db
      .prepare(
        `UPDATE guarded_resources
         SET version = version + 1, value = ?
         WHERE id = ? AND flat_id = ? AND version = ?
           AND EXISTS (SELECT 1 FROM write_attempts WHERE attempt_id = ?)`
      )
      .bind(input.nextValue, input.id, input.flatId, input.expectedVersion, attemptId),
    db
      .prepare(
        `INSERT INTO guarded_outbox(id, attempt_id, resource_id, version)
         SELECT ?, attempt_id, resource_id, expected_version + 1
         FROM write_attempts WHERE attempt_id = ?`
      )
      .bind(input.eventId, attemptId)
  ])) as Array<{ meta?: { changes?: number } }>

  if ((outboxResult?.meta?.changes ?? 0) === 1) {
    return { status: 'committed', version: input.expectedVersion + 1, value: input.nextValue }
  }
  return { status: 'conflict' }
}

/**
 * Proves that a late CHECK failure in a D1 batch rolls back earlier writes in the same batch.
 */
export async function failingInvariantBatchRollsBack(
  db: D1LikeDatabase,
  resourceId: string
): Promise<boolean> {
  let rolledBack = false
  try {
    await db.batch([
      db.prepare('UPDATE guarded_resources SET value = ? WHERE id = ?').bind('should-rollback', resourceId),
      // Violates CHECK (id = 1)
      db.prepare('INSERT INTO guarded_invariant_checks(id) VALUES (2)')
    ])
  } catch {
    rolledBack = true
  }
  const row = await db.prepare('SELECT value FROM guarded_resources WHERE id = ?').bind(resourceId).first<{ value: string }>()
  return rolledBack && row?.value !== 'should-rollback'
}
