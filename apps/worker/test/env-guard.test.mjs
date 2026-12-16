import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Target module does not exist yet (TDD Red)
const modPromise = import('../../../scripts/check-env-guard.mjs')

test('environment guard validates current repository product isolation', async () => {
  const { runEnvironmentGuard } = await modPromise
  const result = runEnvironmentGuard(join(import.meta.dirname, '../../..'))
  assert.equal(result.ok, true, `Expected guard to pass: ${result.errors.join('; ')}`)
})

test('environment guard rejects probe bindings in product manifest', async (t) => {
  const { validateProductManifest } = await modPromise
  const badToml = `
name = "rota-staging"
main = "src/index.ts"
compatibility_date = "2026-01-01"
workers_dev = false

[env.staging]
name = "rota-dev"
workers_dev = false
preview_urls = false
[env.staging.vars]
ENVIRONMENT = "staging"
REGISTRATION_OPEN = "true"
CLERK_AUDIENCE = "rota-probe"
ALLOWED_ORIGIN = "http://localhost:8787"
[[env.staging.d1_databases]]
binding = "DB"
database_name = "rota-dev"
database_id = "db0b24f6-3f31-446b-b1e4-7eb3deabbcbc"
migrations_dir = "src/db/migrations"
`
  const errors = validateProductManifest(badToml)
  assert.ok(errors.some((e) => e.includes('probe')), `Expected probe binding error, got: ${errors}`)
  assert.ok(errors.some((e) => e.includes('REGISTRATION_OPEN')), `Expected registration closed error, got: ${errors}`)
  assert.ok(errors.some((e) => e.includes('src/db/migrations')), `Expected probe migrations_dir error, got: ${errors}`)
})

test('environment guard rejects probe tables in product migration chain', async (t) => {
  const { validateProductMigrations } = await modPromise
  const dir = mkdtempSync(join(tmpdir(), 'rota-mig-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(dir, { recursive: true })
  writeFileSync(
    join(dir, '0001_bad.sql'),
    `CREATE TABLE app_users (subject TEXT PRIMARY KEY, operator INTEGER NOT NULL DEFAULT 0);
     CREATE TABLE notes (id TEXT PRIMARY KEY);
     CREATE TABLE memberships (flat_id TEXT, subject TEXT);`
  )
  const errors = validateProductMigrations(dir)
  assert.ok(errors.some((e) => e.includes('notes')), `Expected probe table 'notes' error, got: ${errors}`)
  assert.ok(errors.some((e) => e.includes('memberships')), `Expected probe table 'memberships' error, got: ${errors}`)
  assert.ok(errors.some((e) => e.includes('operator')), `Expected probe column 'operator' error, got: ${errors}`)
})
