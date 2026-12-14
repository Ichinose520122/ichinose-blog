import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { clientAddress, loginGuard } from '../login-guard.mjs'

const rejected = async () => { throw Object.assign(new Error('mock rejection'), {status:401}) }
const accepted = async () => 'ok'
const setup = t => {
  const db = new DatabaseSync(':memory:')
  t.after(()=>db.close())
  let time = 0
  const create = () => loginGuard(db, () => time)
  return { create, guard:create(), advance:ms=>{time+=ms} }
}

test('local cooldown survives rebuilding the guard and expires without extension',async t=>{
  const {create,guard,advance}=setup(t)
  for(let n=1;n<=4;n++)await assert.rejects(guard.verify('local',rejected),{status:401})
  await assert.rejects(guard.verify('local',rejected),{status:429,retryAfter:900})
  const reopened=create()
  advance(899001)
  await assert.rejects(reopened.verify('local',accepted),{status:429,retryAfter:1})
  advance(999)
  assert.equal(await reopened.verify('local',accepted),'ok')
})
test('account cooldown increases across sources and remains bounded',async t=>{
  const {guard,advance}=setup(t)
  for(let n=1;n<=11;n++)await assert.rejects(guard.verify('source'+n,rejected),{status:401})
  for(const seconds of [5,10,20,40,60,60]){
    await assert.rejects(guard.verify('shared'+seconds,rejected),{status:429,retryAfter:seconds})
    await assert.rejects(guard.verify('another',accepted),{status:429})
    advance(seconds*1000)
  }
  assert.equal(await guard.verify('another',accepted),'ok')
})
test('success clears source failures and concurrent checks are bounded',async t=>{
  const {guard}=setup(t)
  for(let n=1;n<=4;n++)await assert.rejects(guard.verify('local',rejected),{status:401})
  const pending=guard.verify('local',accepted)
  await assert.rejects(guard.verify('other',accepted),{status:429})
  await pending
  await assert.rejects(guard.verify('local',rejected),{status:401})
})
test('only an explicitly trusted proxy may supply an address',()=>{
  const request={socket:{remoteAddress:'::ffff:127.0.0.1'},headers:{'x-real-ip':'192.0.2.9'}}
  assert.equal(clientAddress(request),'127.0.0.1')
  assert.equal(clientAddress(request,true),'192.0.2.9')
  request.headers['x-real-ip']='invalid'
  assert.equal(clientAddress(request,true),'127.0.0.1')
})
