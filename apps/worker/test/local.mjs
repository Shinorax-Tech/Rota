import { DatabaseSync } from 'node:sqlite'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'

// Node's native TypeScript loader needs explicit extensions. Substitute only
// the Workers base class. The actual room publish and authorization code runs.
registerHooks({
  resolve(name, ctx, next) {
    if (name === 'cloudflare:workers') return {
      url:'data:text/javascript,export class DurableObject { constructor(ctx,env){this.ctx=ctx;this.env=env} }',shortCircuit:true
    }
    if (ctx.parentURL?.endsWith('.ts') && name.startsWith('./')) return next(name+'.ts',ctx)
    return next(name,ctx)
  }
})
const {default: worker, FlatRoom} = await import('../src/index.ts')
export const migration = readFileSync('src/db/migrations/0001_probe.sql','utf8')

export function setup(bindings) {
  const db = new DatabaseSync(':memory:')
  db.exec(migration)
  const DB = {
    prepare(sql) {
      const query = db.prepare(sql)
      let values = []
      return {
        bind(...args) {values=args; return this},
        first:()=>query.get(...values),
        all:()=>({results:query.all(...values)}),
        run:()=>({meta:query.run(...values)}),
        execute:()=>query.columns().length ? {results:query.all(...values)} : {meta:query.run(...values)}
      }
    },
    batch(stmts) {
      db.exec('BEGIN')
      try {
        const result = stmts.map(s=>s.execute())
        db.exec('COMMIT')
        return result
      } catch(e) {db.exec('ROLLBACK');throw e}
    }
  }
  const objects = new Map(), rooms = new Map()
  const env = {...bindings,DB,
    FILES:{put:(k,body)=>objects.set(k,{body}),get:k=>objects.get(k)},
    ROOMS:{getByName:k=>new FlatRoom({getWebSockets:()=>rooms.get(k)??[]},env)}
  }
  async function send(path, options) {
    const pending=[]
    const res=await worker.fetch(new Request('https://local.test'+path,options),env,{waitUntil:p=>pending.push(p)})
    await Promise.all(pending)
    return res
  }
  return {db,rooms,send,flush:()=>worker.scheduled({},env)}
}
