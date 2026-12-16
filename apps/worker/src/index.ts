import { z } from 'zod'
import { session, webhook } from './auth'
import { FlatRoom, flush, member } from './room'
export { FlatRoom }

export interface Env {
  DB: D1Database
  FILES: R2Bucket
  ROOMS: DurableObjectNamespace<FlatRoom>
  CLERK_ISSUER: string
  CLERK_AUDIENCE: string
  CLERK_JWT_KEY: string
  CLERK_WEBHOOK_SIGNING_SECRET: string
  ALLOWED_ORIGIN: string
}

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
const json = (value: unknown,status=200) => Response.json(value,{status,headers})
const error = (status: number,code: string) => json({error:{code,requestId:crypto.randomUUID()}},status)
const note = z.object({body:z.string().trim().min(1).max(160)}).strict()
const key = z.string().regex(/^[a-zA-Z0-9_-]{8,80}$/)

async function route(req: Request, env: Env, ctx: ExecutionContext) {
  const {pathname} = new URL(req.url)
  const method = req.method
  if (req.headers.has('origin') && req.headers.get('origin') !== env.ALLOWED_ORIGIN) return error(403,'ORIGIN')
  if (method==='GET' && pathname==='/api/v1/health') return json({ok:true})
  if (method==='POST' && pathname==='/webhooks/clerk') {
    return await webhook(req, env) ? json({ok:true}) : error(401,'SIGNATURE')
  }
  const identity = await session(req,env)
  if (!identity) return error(401,'SESSION')
  const {subject} = identity
  const sql = (s:string,...args:string[]) => env.DB.prepare(s).bind(...args)
  await sql('INSERT OR IGNORE INTO app_users(subject) VALUES (?)',subject).run()
  if (pathname==='/api/v1/admin/probe' && method==='GET') {
    if (!identity.mfa) return error(403,'FORBIDDEN')
    const log = await sql("INSERT INTO audit(subject,action) SELECT subject,'probe' FROM app_users WHERE subject=? AND disabled=0 AND operator=1",subject).run()
    return log.meta.changes ? json({authorized:true}) : error(403,'FORBIDDEN')
  }
  const match = /^\/api\/v1\/flats\/([a-zA-Z0-9_-]{1,64})\/(notes|events|file)$/.exec(pathname)
  if (!match) return error(404,'NOT_FOUND')
  const flat = match[1]!
  const resource = match[2]
  if (!await member(env.DB,flat,subject)) return error(403,'FORBIDDEN')
  if (resource==='events' && method==='GET' && req.headers.get('upgrade')?.toLowerCase()==='websocket') {
    const room = env.ROOMS.getByName(flat)
    return room.fetch('https://room.local/',{headers:{Upgrade:'websocket','x-sub':subject,'x-exp':String(identity.expires)}})
  }
  if (resource==='notes' && method==='GET') {
    const rows = await sql('SELECT n.id,n.body FROM notes n JOIN memberships m ON n.flat_id=m.flat_id JOIN app_users u ON u.subject=m.subject WHERE m.subject=? AND u.disabled=0 AND n.flat_id=? ORDER BY n.rowid DESC LIMIT 20',subject,flat).all()
    return json({notes:rows.results})
  }
  if (resource==='notes' && method==='POST') {
    const requestKey = key.safeParse(req.headers.get('idempotency-key'))
    if (!requestKey.success || req.headers.get('content-type')?.split(';')[0] !== 'application/json') return error(400,'INVALID_REQUEST')
    if (Number(req.headers.get('content-length') ?? Infinity)>2048) return error(413,'SIZE')
    const input = note.safeParse(await req.json().catch(()=>null))
    if (!input.success) return error(400,'INVALID_NOTE')
    const id = crypto.randomUUID()
    const [, , existing] = await env.DB.batch<{id:string,body:string}>([
      sql(`INSERT INTO notes(id,flat_id,author,request_key,body)
        SELECT ?,m.flat_id,m.subject,?,? FROM memberships m JOIN app_users u ON u.subject=m.subject
        WHERE m.flat_id=? AND m.subject=? AND u.disabled=0
        ON CONFLICT(flat_id,author,request_key) DO NOTHING`,id,requestKey.data,input.data.body,flat,subject),
      sql('INSERT INTO outbox(id) SELECT id FROM notes WHERE id=?',id),
      sql('SELECT n.id,n.body FROM notes n JOIN memberships m ON n.author=m.subject AND n.flat_id=m.flat_id JOIN app_users u ON u.subject=m.subject WHERE n.flat_id=? AND n.author=? AND n.request_key=? AND u.disabled=0',flat,subject,requestKey.data)
    ])
    const row = existing!.results[0]
    if (!row) return error(403,'FORBIDDEN')
    if (row.body !== input.data.body) return error(409,'KEY_REUSED')
    ctx.waitUntil(flush(env))
    return json(row)
  }
  // Fixed-size, per-user probe object only. No receipt ingestion in this slice.
  const path = flat + '/' + encodeURIComponent(subject) + '/probe'
  if (resource==='file' && method==='PUT') {
    if (req.headers.get('content-type')!=='application/octet-stream' || Number(req.headers.get('content-length')??Infinity)>4096) return error(400,'INVALID_FILE')
    await env.FILES.put(path,await req.arrayBuffer())
    return json({ok:true})
  }
  if (resource==='file' && method==='GET') {
    const file = await env.FILES.get(path)
    return file ? new Response(file.body,{headers:{...headers,'Content-Type':'application/octet-stream','Content-Disposition':'attachment'}}) : error(404,'NOT_FOUND')
  }
  return error(405,'METHOD')
}

export default {
  async fetch(req,env,ctx) {
    try { return await route(req,env,ctx) }
    catch { return error(500,'INTERNAL') }
  },
  async scheduled(_event,env) { await flush(env) }
} satisfies ExportedHandler<Env>
