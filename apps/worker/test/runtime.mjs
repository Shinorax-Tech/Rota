import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { SignJWT, exportSPKI, generateKeyPair } from 'jose'
import test from 'node:test'
import assert from 'node:assert/strict'

test('workerd D1 migration, socket invalidation and R2 round trip', {timeout:30000}, async t=>{
  const {privateKey, publicKey}=await generateKeyPair('RS256')
  const script=(await build({entryPoints:['src/index.ts'],bundle:true,write:false,
    platform:'browser',format:'esm',external:['node:*','cloudflare:*']})).outputFiles[0].text
  const origin='https://local.test'
  const options=await convertV4MiniflareOptions({
    modules:true,script,compatibilityDate:'2026-01-01',compatibilityFlags:['nodejs_compat'],
    bindings:{CLERK_ISSUER:origin,CLERK_JWT_KEY:await exportSPKI(publicKey),
      CLERK_AUDIENCE:'rota',ALLOWED_ORIGIN:origin},
    d1Databases:['DB'],r2Buckets:['FILES'],durableObjects:{ROOMS:{className:'FlatRoom',useSQLite:true}}
  })
  const mf=new Miniflare(options)
  t.after(()=>mf.dispose())
  const db=await mf.getD1Database('DB')
  const migration=readFileSync('src/db/migrations/0001_probe.sql','utf8')
  for (const sql of migration.split(';').filter(s=>s.trim())) await db.prepare(sql).run()
  await db.exec("INSERT INTO app_users(subject) VALUES ('A'); INSERT INTO flats VALUES ('home'); INSERT INTO memberships VALUES ('home','A');")
  const token=await new SignJWT({sid:'session',sub:'A',aud:'rota',iss:origin})
    .setIssuedAt().setExpirationTime('2m').setProtectedHeader({alg:'RS256'}).sign(privateKey)
  const request=(path,method='GET',headers={},body)=>mf.dispatchFetch(origin+'/api/v1/flats/'+path,{
    method,headers:{authorization:'Bearer '+token,...headers},body})
  assert.equal((await request('away/notes')).status,403)
  const ws=(await request('home/events','GET',{upgrade:'websocket'})).webSocket
  assert.ok(ws)
  const received=new Promise(resolve=>ws.addEventListener('message',e=>resolve(JSON.parse(e.data)),{once:true}))
  ws.accept()
  const saved=await request('home/notes','POST',{'content-type':'application/json','idempotency-key':'test-key-1'},'{"body":"test"}')
  assert.equal(saved.status,200)
  const note=await saved.json()
  assert.deepEqual(await received,{type:'note.created',id:note.id})
  ws.close()
  assert.deepEqual(await (await request('home/notes')).json(),{notes:[note]})
  assert.equal((await request('home/file','PUT',{'content-type':'application/octet-stream'},'test')).status,200)
  assert.equal(await (await request('home/file')).text(),'test')

  // A missed update is recovered by fetching canonical state after reconnect.
  const second = await request('home/notes','POST',{
    'content-type':'application/json','idempotency-key':'test-key-2'
  },'{"body":"while disconnected"}')
  assert.equal(second.status,200)
  // The Worker dispatches in waitUntil. Allow that delivery to finish before
  // opening the second socket so this tests a genuinely missed event.
  for (let i=0; i<100; i++) {
    const pending=await db.prepare('SELECT count(*) AS n FROM outbox WHERE sent=0').first()
    if (!pending.n) break
    if (i===99) assert.fail('Outbox did not drain')
    await new Promise(resolve=>setTimeout(resolve,25))
  }
  const reconnected=(await request('home/events','GET',{upgrade:'websocket'})).webSocket
  assert.ok(reconnected)
  const closed=new Promise((resolve,reject)=>{
    reconnected.addEventListener('close',event=>{
      reconnected.close()
      resolve(event.code)
    },{once:true})
    reconnected.addEventListener('message',()=>reject(Error('Delivered event after removal')))
  })
  reconnected.accept()
  assert.deepEqual(await (await request('home/notes')).json(),{notes:[await second.json(),note]})
  await db.exec("INSERT INTO app_users(subject) VALUES ('B'); INSERT INTO memberships VALUES ('home','B'); DELETE FROM memberships WHERE subject='A';")
  assert.equal((await request('home/file')).status,403)
  assert.equal((await request('home/events','GET',{upgrade:'websocket'})).status,403)
  const other=await new SignJWT({sid:'other',sub:'B',aud:'rota',iss:origin})
    .setIssuedAt().setExpirationTime('2m').setProtectedHeader({alg:'RS256'}).sign(privateKey)
  const change=await request('home/notes','POST',{
    authorization:'Bearer '+other,'content-type':'application/json','idempotency-key':'test-key-3'
  },'{"body":"after removal"}')
  assert.equal(change.status,200)
  assert.equal(await closed,1008)
})
