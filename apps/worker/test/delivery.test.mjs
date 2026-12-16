import test from 'node:test'
import assert from 'node:assert/strict'
import {deliver} from '../src/delivery.ts'

test('Resend simulation honors late opt-out, address verification and removal',async()=>{
  const destination={channel:'email',address:'sample@example.invalid',verified:true,suppressed:false}
  const state={destination,member:true,enabled:true}
  let count=0
  const send=()=>deliver('event',async()=>state,async()=>{count++;return 202})
  assert.equal(await send(),'accepted')
  destination.suppressed=true
  assert.equal(await send(),'suppressed')
  destination.suppressed=false
  destination.verified=false
  assert.equal(await send(),'suppressed')
  destination.verified=true
  state.member=false
  assert.equal(await send(),'suppressed')
  assert.equal(count,1)
})
test('FCM simulation distinguishes provider acceptance, retry and uncertain results',async()=>{
  const state={member:true,enabled:true,destination:{channel:'push',device:'synthetic'}}
  const send=status=>deliver('event',async()=>state,async(channel,_,data)=>{
    assert.equal(channel,'push')
    assert.deepEqual(Object.keys(data),['eventId','title','message'])
    if (!status) throw Error()
    return status
  })
  assert.equal(await send(200),'accepted')
  assert.equal(await send(429),'retry')
  assert.equal(await send(400),'failed')
  assert.equal(await send(null),'unknown')
  state.enabled=false
  assert.equal(await send(200),'suppressed')
})
