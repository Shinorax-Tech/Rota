import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const PROBE_IDENTIFIERS = [
  'rota-local-poc',
  'rota-local-private',
  'rota-local',
  'rota-dev',
  'rota-probe',
  '00000000-0000-0000-0000-000000000000',
  'db0b24f6-3f31-446b-b1e4-7eb3deabbcbc',
  'striking-lioness-885.clerk.accounts.dev',
  'CLERK_JWT_KEY',
  'http://localhost',
  'http://127.0.0.1'
]

const PROBE_TABLES = ['notes', 'outbox', 'audit', 'memberships']

function extractMatches(text, regex) {
  const values = []
  for (const match of text.matchAll(regex)) {
    if (match[1]) values.push(match[1])
  }
  return values
}

export function validateProductManifest(tomlContent) {
  const errors = []

  for (const forbidden of PROBE_IDENTIFIERS) {
    if (tomlContent.includes(forbidden)) {
      errors.push(`Product manifest contains forbidden probe identifier: ${forbidden}`)
    }
  }

  if (/\bmigrations_dir\s*=\s*"src\/db\/migrations"/.test(tomlContent)) {
    errors.push('Product manifest references probe migrations_dir "src/db/migrations"')
  }

  if (!/\bmain\s*=\s*"src\/product\/index\.ts"/.test(tomlContent)) {
    errors.push('Product manifest must target "src/product/index.ts"')
  }

  if (!/\bdirectory\s*=\s*"\.\/public-product"/.test(tomlContent)) {
    errors.push('Product manifest assets directory must be "./public-product"')
  }

  if (/\bclass_name\s*=\s*"FlatRoom"/.test(tomlContent)) {
    errors.push('Product manifest must not bind probe Durable Object class "FlatRoom"')
  }

  if (!tomlContent.includes('[env.staging]')) {
    errors.push('Product manifest missing [env.staging]')
  }
  if (!tomlContent.includes('[env.production]')) {
    errors.push('Product manifest missing [env.production]')
  }

  if (/workers_dev\s*=\s*true/.test(tomlContent)) {
    errors.push('Product manifest must disable workers_dev (set workers_dev = false)')
  }
  if (/preview_urls\s*=\s*true/.test(tomlContent)) {
    errors.push('Product manifest must disable preview_urls (set preview_urls = false)')
  }

  const registrationMatches = extractMatches(tomlContent, /REGISTRATION_OPEN\s*=\s*"([^"]+)"/g)
  if (registrationMatches.length < 2 || registrationMatches.some((v) => v !== 'false')) {
    errors.push('Product manifest must keep REGISTRATION_OPEN = "false" on staging and production')
  }

  const migrationDirs = extractMatches(tomlContent, /migrations_dir\s*=\s*"([^"]+)"/g)
  if (migrationDirs.length < 2 || migrationDirs.some((d) => d !== 'src/db/product-migrations')) {
    errors.push('Product manifest D1 bindings must all use migrations_dir = "src/db/product-migrations"')
  }

  const envBlocks = {
    staging: tomlContent.split('[env.staging]')[1]?.split('[env.production]')[0] ?? '',
    production: tomlContent.split('[env.production]')[1] ?? ''
  }

  for (const [envName, block] of Object.entries(envBlocks)) {
    if (!block) continue
    if (!new RegExp(`ENVIRONMENT\\s*=\\s*"${envName}"`).test(block)) {
      errors.push(`[env.${envName}] must declare ENVIRONMENT = "${envName}"`)
    }
    if (!/workers_dev\s*=\s*false/.test(block)) {
      errors.push(`[env.${envName}] must explicitly set workers_dev = false`)
    }
    if (!/preview_urls\s*=\s*false/.test(block)) {
      errors.push(`[env.${envName}] must explicitly set preview_urls = false`)
    }
  }

  const dbNames = extractMatches(tomlContent, /database_name\s*=\s*"([^"]+)"/g)
  const dbIds = extractMatches(tomlContent, /database_id\s*=\s*"([^"]+)"/g)
  const buckets = extractMatches(tomlContent, /bucket_name\s*=\s*"([^"]+)"/g)
  const queues = extractMatches(tomlContent, /queue\s*=\s*"([^"]+)"/g)
  const audiences = extractMatches(tomlContent, /CLERK_AUDIENCE\s*=\s*"([^"]+)"/g)

  if (new Set(dbNames).size < 2) errors.push('Staging and production must use distinct D1 database_name values')
  if (new Set(dbIds).size < 2) errors.push('Staging and production must use distinct D1 database_id values')
  if (new Set(buckets).size < 2) errors.push('Staging and production must use distinct R2 bucket_name values')
  if (new Set(queues).size < 2) errors.push('Staging and production must use distinct Queue names')
  if (new Set(audiences).size < 2) errors.push('Staging and production must use distinct CLERK_AUDIENCE values')

  return errors
}

export function validateProductMigrations(migrationsDir) {
  const errors = []
  if (!existsSync(migrationsDir)) {
    return [`Missing product migrations directory: ${migrationsDir}`]
  }
  const files = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()
  if (files.length === 0) {
    return [`No SQL migrations found in ${migrationsDir}`]
  }

  for (const file of files) {
    const sql = readFileSync(join(migrationsDir, file), 'utf8')
    const stripped = sql.replace(/--.*$/gm, '')

    for (const table of PROBE_TABLES) {
      const pattern = new RegExp(`CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?["'\`]?${table}["'\`]?\\b`, 'i')
      if (pattern.test(stripped)) {
        errors.push(`Product migration ${file} defines forbidden probe table "${table}"`)
      }
    }

    if (/CREATE\s+TABLE\s+[\s\S]*?\bapp_users\b[\s\S]*?\boperator\b\s+INTEGER/i.test(stripped)) {
      errors.push(`Product migration ${file} uses forbidden probe app_users.operator flag`)
    }
  }

  return errors
}

export function validatePinnedVersions(repoRoot) {
  const errors = []
  const requiredFiles = [
    '.node-version',
    '.flutter-version',
    'apps/worker/package.json',
    'apps/worker/package-lock.json',
    'apps/client/pubspec.yaml',
    'apps/client/pubspec.lock'
  ]
  for (const rel of requiredFiles) {
    if (!existsSync(join(repoRoot, rel))) {
      errors.push(`Missing pinned version or lockfile: ${rel}`)
    }
  }

  const pkgPath = join(repoRoot, 'apps/worker/package.json')
  if (existsSync(pkgPath)) {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
    for (const section of ['dependencies', 'devDependencies']) {
      for (const [name, version] of Object.entries(pkg[section] ?? {})) {
        if (/^[\^~*]|latest/i.test(String(version))) {
          errors.push(`Unpinned worker ${section} entry ${name}: ${version}`)
        }
      }
    }
  }

  return errors
}

export function validateSecretHygiene(repoRoot) {
  const errors = []
  const scanRoots = [
    'apps/worker/src',
    'apps/worker/public-product',
    'apps/client/lib',
    'packages'
  ]
  const secretPatterns = [
    { name: 'Clerk live key', regex: /\b(?:pk|sk)_live_[A-Za-z0-9]{10,}/ },
    { name: 'Clerk secret test key', regex: /\bsk_test_[A-Za-z0-9]{10,}/ },
    { name: 'Webhook signing secret', regex: /\bwhsec_[A-Za-z0-9+/=]{12,}/ },
    { name: 'Private key PEM', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ }
  ]

  function walk(dir) {
    if (!existsSync(dir)) return
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry)
      const st = statSync(full)
      if (st.isDirectory()) {
        if (entry === 'node_modules' || entry === '.dart_tool' || entry === '.git') continue
        walk(full)
      } else if (/\.(ts|tsx|js|mjs|dart|yaml|yml|json|html|sql|toml)$/i.test(entry)) {
        const text = readFileSync(full, 'utf8')
        for (const { name, regex } of secretPatterns) {
          if (regex.test(text)) {
            errors.push(`Potential secret (${name}) found in ${full}`)
          }
        }
      }
    }
  }

  for (const rel of scanRoots) {
    walk(join(repoRoot, rel))
  }

  return errors
}

export function runEnvironmentGuard(repoRoot) {
  const errors = []

  const productTomlPath = join(repoRoot, 'apps/worker/wrangler.product.toml')
  if (!existsSync(productTomlPath)) {
    errors.push('Missing apps/worker/wrangler.product.toml')
  } else {
    errors.push(...validateProductManifest(readFileSync(productTomlPath, 'utf8')))
  }

  const probeMigration = join(repoRoot, 'apps/worker/src/db/migrations/0001_probe.sql')
  if (!existsSync(probeMigration)) {
    errors.push('Probe migration chain must remain preserved at apps/worker/src/db/migrations/0001_probe.sql')
  }

  errors.push(...validateProductMigrations(join(repoRoot, 'apps/worker/src/db/product-migrations')))
  errors.push(...validatePinnedVersions(repoRoot))
  errors.push(...validateSecretHygiene(repoRoot))

  return { ok: errors.length === 0, errors }
}

if (import.meta.url === `file://${resolve(process.argv[1] ?? '').replace(/\\/g, '/')}` || process.argv[1]?.endsWith('check-env-guard.mjs')) {
  const repoRoot = resolve(import.meta.dirname, '..')
  const result = runEnvironmentGuard(repoRoot)
  if (!result.ok) {
    console.error('Environment guard failed:')
    for (const err of result.errors) console.error(` - ${err}`)
    process.exit(1)
  }
  console.log('Environment guard passed: product manifests, migrations, lockfiles, and secret hygiene verified.')
}
