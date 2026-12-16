import { importSPKI, jwtVerify } from 'jose'
import { verifyWebhook } from '@clerk/backend/webhooks'
import type { Env } from './index'

export async function session(req: Request, env: Env) {
  const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1]
  if (!token || !env.CLERK_ISSUER || !env.CLERK_AUDIENCE || !env.ALLOWED_ORIGIN) return
  try {
    const key = await importSPKI(env.CLERK_JWT_KEY.replaceAll('\\n','\n'), 'RS256')
    const { payload } = await jwtVerify(token, key, {
      algorithms: ['RS256'], issuer: env.CLERK_ISSUER, audience: env.CLERK_AUDIENCE,
      requiredClaims: ['exp','iat','sub','sid'], maxTokenAge: '5m'
    })
    if (!payload.sub || typeof payload.sid !== 'string' || !payload.sid ||
        (payload.azp !== undefined && payload.azp !== env.ALLOWED_ORIGIN)) return
    const factor = Array.isArray(payload.fva) ? payload.fva[1] : undefined
    return { subject: payload.sub, expires: payload.exp!,
      mfa: Number.isInteger(factor) && factor >= 0 && factor <= 10 }
  } catch { return }
}

export async function webhook(req: Request, env: Env) {
  if (!env.CLERK_WEBHOOK_SIGNING_SECRET) return false
  const event = await verifyWebhook(req, { signingSecret: env.CLERK_WEBHOOK_SIGNING_SECRET }).catch(() => null)
  if (!event) return false
  if (event.type === 'user.deleted' && event.data.id) {
    // A deletion tombstone wins even if an older creation event arrives later.
    await env.DB.prepare('INSERT INTO app_users(subject,disabled) VALUES (?,1) ON CONFLICT(subject) DO UPDATE SET disabled=1')
      .bind(event.data.id).run()
  } else if (event.type === 'user.created' || event.type === 'user.updated') {
    await env.DB.prepare('INSERT OR IGNORE INTO app_users(subject) VALUES (?)').bind(event.data.id).run()
  }
  return true
}
