import { decodeProtectedHeader, importJWK, jwtVerify, type JWK } from 'jose'
import type { D1LikeDatabase } from './d1-spike.ts'

export interface JwksVerifierConfig {
  jwksUrl: string
  fetchFn?: typeof fetch
  nowSeconds?: () => number
  cacheTtlSeconds?: number
  refreshCooldownSeconds?: number
}

export interface JwksVerifier {
  getKey(kid: string): Promise<CryptoKey | Uint8Array | null>
}

export function createJwksVerifier(config: JwksVerifierConfig): JwksVerifier {
  const fetchFn = config.fetchFn ?? fetch
  const nowFn = config.nowSeconds ?? (() => Math.floor(Date.now() / 1000))
  const cacheTtl = config.cacheTtlSeconds ?? 300
  const refreshCooldown = config.refreshCooldownSeconds ?? 10

  let cachedKeys = new Map<string, CryptoKey | Uint8Array>()
  let cacheExpiresAt = 0
  let lastUnknownRefreshAt = -Infinity

  async function refreshKeys(): Promise<boolean> {
    const now = nowFn()
    try {
      const response = await fetchFn(config.jwksUrl, { headers: { accept: 'application/json' } })
      if (!response.ok) return false
      const payload = (await response.json()) as { keys?: JWK[] }
      if (!Array.isArray(payload?.keys)) return false

      const nextMap = new Map<string, CryptoKey | Uint8Array>()
      for (const jwk of payload.keys) {
        if (jwk.kid && jwk.kty === 'RSA' && (jwk.alg === undefined || jwk.alg === 'RS256')) {
          const imported = await importJWK(jwk, 'RS256')
          nextMap.set(jwk.kid, imported)
        }
      }
      cachedKeys = nextMap
      cacheExpiresAt = now + cacheTtl
      return true
    } catch {
      return false
    }
  }

  return {
    async getKey(kid: string) {
      const now = nowFn()
      if (now < cacheExpiresAt) {
        const hit = cachedKeys.get(kid)
        if (hit) return hit
        if (now - lastUnknownRefreshAt < refreshCooldown) {
          return null
        }
        lastUnknownRefreshAt = now
        const refreshed = await refreshKeys()
        return refreshed ? (cachedKeys.get(kid) ?? null) : null
      }
      const refreshed = await refreshKeys()
      if (!refreshed) {
        // Fail closed on expired cache during JWKS outage.
        cachedKeys.clear()
        return null
      }
      return cachedKeys.get(kid) ?? null
    }
  }
}

export interface ProductAuthEnv {
  CLERK_ISSUER: string
  CLERK_AUDIENCE: string
  ALLOWED_ORIGIN: string
}

export interface VerifiedSession {
  subject: string
  sid: string
  expiresAt: number
  mfa: boolean
}

export async function verifyProductSession(
  req: Request,
  env: ProductAuthEnv,
  db: D1LikeDatabase,
  verifier: JwksVerifier,
  nowSeconds = Math.floor(Date.now() / 1000)
): Promise<VerifiedSession | null> {
  const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1]
  if (!token || !env.CLERK_ISSUER || !env.CLERK_AUDIENCE || !env.ALLOWED_ORIGIN) {
    return null
  }

  try {
    const header = decodeProtectedHeader(token)
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
      return null
    }
    const key = await verifier.getKey(header.kid)
    if (!key) return null

    const { payload } = await jwtVerify(token, key, {
      algorithms: ['RS256'],
      issuer: env.CLERK_ISSUER,
      audience: env.CLERK_AUDIENCE,
      requiredClaims: ['exp', 'iat', 'sub', 'sid'],
      maxTokenAge: '5m',
      currentDate: new Date(nowSeconds * 1000)
    })

    if (
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      typeof payload.sid !== 'string' ||
      !payload.sid ||
      typeof payload.exp !== 'number' ||
      (payload.azp !== undefined && payload.azp !== env.ALLOWED_ORIGIN)
    ) {
      return null
    }

    // Immediate revocation and tombstone enforcement on D1.
    const revoked = await db
      .prepare('SELECT 1 AS hit FROM session_revocations WHERE sid = ? AND expires_at >= ?')
      .bind(payload.sid, nowSeconds)
      .first<{ hit: number }>()
    if (revoked) return null

    const tombstone = await db
      .prepare('SELECT 1 AS hit FROM identity_tombstones WHERE clerk_subject = ?')
      .bind(payload.sub)
      .first<{ hit: number }>()
    if (tombstone) return null

    const user = await db
      .prepare('SELECT state FROM app_users WHERE clerk_subject = ?')
      .bind(payload.sub)
      .first<{ state: string }>()
    if (user && user.state !== 'active') return null

    const factorAge = Array.isArray(payload.fva) ? payload.fva[1] : undefined
    const mfa = Number.isInteger(factorAge) && factorAge >= 0 && factorAge <= 10
    return { subject: payload.sub, sid: payload.sid, expiresAt: payload.exp, mfa }
  } catch {
    return null
  }
}

export async function revokeSession(
  db: D1LikeDatabase,
  input: { sid: string; clerkSubject: string; revokedAt: number; expiresAt: number }
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO session_revocations (sid, clerk_subject, revoked_at, expires_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(sid) DO UPDATE SET revoked_at = excluded.revoked_at, expires_at = excluded.expires_at`
    )
    .bind(input.sid, input.clerkSubject, input.revokedAt, input.expiresAt)
    .run()
}

export interface AppUserRecord {
  id: string
  clerk_subject: string
  state: string
}

export async function reconcileUser(
  db: D1LikeDatabase,
  clerkSubject: string,
  nowSeconds: number
): Promise<AppUserRecord> {
  const existing = await db
    .prepare('SELECT id, clerk_subject, state FROM app_users WHERE clerk_subject = ?')
    .bind(clerkSubject)
    .first<AppUserRecord>()
  if (existing) return existing

  const id = `usr_${crypto.randomUUID()}`
  await db
    .prepare(
      `INSERT INTO app_users (id, clerk_subject, state, profile_version, created_at, updated_at)
       SELECT ?, ?, 'active', 1, ?, ?
       WHERE NOT EXISTS (SELECT 1 FROM identity_tombstones WHERE clerk_subject = ?)
       ON CONFLICT(clerk_subject) DO NOTHING`
    )
    .bind(id, clerkSubject, nowSeconds, nowSeconds, clerkSubject)
    .run()

  const resolved = await db
    .prepare('SELECT id, clerk_subject, state FROM app_users WHERE clerk_subject = ?')
    .bind(clerkSubject)
    .first<AppUserRecord>()
  if (!resolved) {
    throw new Error('IDENTITY_TOMBSTONED')
  }
  return resolved
}
