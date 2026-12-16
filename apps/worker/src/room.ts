import { DurableObject } from 'cloudflare:workers'
import type { Env } from './index'

export async function member(db: D1Database, flat: string, sub: string) {
  return db.prepare('SELECT 1 FROM memberships m JOIN app_users u ON m.subject=u.subject WHERE m.flat_id=? AND m.subject=? AND u.disabled=0')
    .bind(flat, sub).first()
}

export class FlatRoom extends DurableObject<Env> {
  async fetch(req: Request) {
    const pair = new WebSocketPair()
    this.ctx.acceptWebSocket(pair[1])
    pair[1].serializeAttachment({ sub: req.headers.get('x-sub'), exp: Number(req.headers.get('x-exp')) })
    return new Response(null, { status: 101, webSocket: pair[0] })
  }
  async publish(flat: string, id: string) {
    for (const socket of this.ctx.getWebSockets()) {
      const { sub, exp } = socket.deserializeAttachment()
      if (exp <= Date.now()/1000 || !await member(this.env.DB,flat,sub)) {
        socket.close(1008, 'Reauthenticate')
      } else {
        socket.send(JSON.stringify({ type: 'note.created', id }))
      }
    }
  }
  webSocketMessage(socket: WebSocket) { socket.close(1008, 'Receive only') }
}

export async function flush(env: Env) {
  const {results} = await env.DB.prepare('SELECT n.id,n.flat_id FROM outbox o JOIN notes n ON o.id=n.id WHERE o.sent=0 LIMIT 25')
    .all<{ id: string, flat_id: string }>()
  for (const row of results) {
    await env.ROOMS.getByName(row.flat_id).publish(row.flat_id, row.id)
    await env.DB.prepare('UPDATE outbox SET sent=1 WHERE id=?').bind(row.id).run()
  }
}
