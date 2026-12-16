import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac,randomBytes} from 'node:crypto'
import {generateKeyPair,exportSPKI,SignJWT} from 'jose'
import {setup} from './local.mjs'

const {publicKey,privateKey}=await generateKeyPair('RS256')
const secret=randomBytes(32)
const issuer='https://clerk.test'
const origin='https://local.test'
const bindings={CLERK_JWT_KEY:await exportSPKI(publicKey),CLERK_ISSUER:issuer,
  CLERK_AUDIENCE:'rota',ALLOWED_ORIGIN:origin,CLERK_WEBHOOK_SIGNING_SECRET:'whsec_'+secret.toString('base64')}
const sign=(sub,claims={})=>new SignJWT({sub,iss:issuer,sid:'s',azp:origin,aud:'rota',
  exp:Math.floor(Date.now()/1000)+60,...claims}).setProtectedHeader({alg:'RS256'}).setIssuedAt().sign(privateKey)
const path='/api/v1/flats/home/notes'
const file='/api/v1/flats/home/file'
const admin='/api/v1/admin/probe'
function fixture(t){
  const {db,send,rooms,flush}=setup(bindings)
  t.after(()=>db.close())
  db.exec(`INSERT INTO app_users(subject,operator) VALUES ('A',1),('B',0),('C',0);
    INSERT INTO flats VALUES ('home'),('away');
    INSERT INTO memberships VALUES ('home','A'),('home','B'),('away','C');`)
  async function request(sub,url=path,opts={},claims={}) {
    const headers={authorization:'Bearer '+await sign(sub,claims),...opts.headers}
    if(opts.body) headers['content-length']=String(Buffer.byteLength(opts.body))
    return send(url,{...opts,headers})
  }
  const write=(body='Test',id='request-01',sub='A')=>request(sub,path,{method:'POST',
    headers:{'content-type':'application/json','idempotency-key':id},body:JSON.stringify({body})})
  return {request,db,write,rooms,send,flush}
}

test('reject invalid session claims and reconcile a new subject once',async t=>{
  const {request,send,db}=fixture(t)
  assert.equal((await send(path)).status,401)
  for(const bad of [{iss:'wrong'},{aud:'wrong'},{azp:'wrong'},{exp:1},{sid:''}])
    assert.equal((await request('A',path,{},bad)).status,401)
  for(let i=0;i<2;i++) assert.equal((await request('new')).status,403)
  assert.equal(db.prepare("SELECT count(*) n FROM app_users WHERE subject='new'").get().n,1)
})
test('operator status and MFA required together and success audited',async t=>{
  const {request,db}=fixture(t)
  assert.equal((await request('A',admin)).status,403)
  assert.equal((await request('B',admin,{},{fva:[0,1]})).status,403)
  assert.equal((await request('A',admin,{},{fva:[0,1]})).status,200)
  assert.equal(db.prepare('SELECT count(*) n FROM audit').get().n,1)
})
test('scoped writes, replay and conflict',async t=>{
  const {request,write}=fixture(t)
  assert.equal((await request('C')).status,403)
  assert.equal((await write('Test','request-01','C')).status,403)
  assert.equal((await write(' ')).status,400)
  const first=await write()
  assert.equal(first.status,200)
  const data=await first.json()
  assert.deepEqual(await (await write()).json(),data)
  assert.equal((await write('changed')).status,409)
  const result=await request('B')
  assert.equal(result.headers.get('cache-control'),'no-store')
  assert.deepEqual(await result.json(),{notes:[data]})
})
test('outbox failure rolls back note atomically',async t=>{
  const {db,write}=fixture(t)
  db.exec("CREATE TRIGGER fail BEFORE INSERT ON outbox BEGIN SELECT RAISE(ABORT,'rollback'); END")
  assert.equal((await write()).status,500)
  assert.equal(db.prepare('SELECT count(*) n FROM notes').get().n,0)
})
test('room invalidation contains only event and ID, rechecks membership on replay',async t=>{
  const {rooms,write,db,flush}=fixture(t)
  const events=[]
  rooms.set('home',[{deserializeAttachment:()=>({sub:'B',exp:Date.now()/1000+60}),
    send:s=>events.push(JSON.parse(s)),close:code=>events.push(code)}])
  const {id}=await (await write()).json()
  assert.deepEqual(events,[{type:'note.created',id}])
  db.exec("DELETE FROM memberships WHERE subject='B'; UPDATE outbox SET sent=0")
  await flush()
  assert.equal(events[1],1008)
})
test('private file round trip denies another flat and isolates members',async t=>{
  const {request}=fixture(t)
  const opts={method:'PUT',headers:{'content-type':'application/octet-stream'},body:'fixture'}
  assert.equal((await request('A',file,opts)).status,200)
  assert.equal(await (await request('A',file)).text(),'fixture')
  assert.equal((await request('B',file)).status,404)
  assert.equal((await request('C',file,opts)).status,403)
  assert.equal((await request('A',file,{...opts,body:'x'.repeat(4097)})).status,400)
})
test('signed Clerk webhook replay and late creation cannot revive deleted subject',async t=>{
  const {request,send}=fixture(t)
  const hook=(type,tamper=false)=>{
    const body=JSON.stringify({object:'event',type,data:{id:'A'}})
    const ts=String(Math.floor(Date.now()/1000))
    const sig=createHmac('sha256',secret).update('msg_1.'+ts+'.'+body).digest('base64')
    return send('/webhooks/clerk',{method:'POST',body:tamper?body+' ':body,headers:{
      'content-type':'application/json','svix-id':'msg_1','svix-timestamp':ts,'svix-signature':'v1,'+sig}})
  }
  assert.equal((await hook('user.deleted',true)).status,401)
  for(const event of ['user.deleted','user.deleted','user.created']) assert.equal((await hook(event)).status,200)
  assert.equal((await request('A')).status,403)
})
