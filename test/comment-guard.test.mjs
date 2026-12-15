import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {commentGuard} from '../comment-guard.mjs'
import {defaults} from '../model.mjs'

function setup(t,settings=defaults){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec(`CREATE TABLE comments(id INTEGER PRIMARY KEY,author TEXT,body TEXT,created TEXT,slug TEXT,approved INTEGER DEFAULT 0);
    INSERT INTO comments(author,body) VALUES ('old','legacy')`)
  let time=0
  const create=()=>commentGuard(db,()=>time)
  let guard=create()
  function submit(text,address='192.0.2.1',slug='@guestbook'){
    guard.submit({address,slug,text,author:'访客',settings})
  }
  return {db,submit,reopen(){guard=create();return guard},advance:ms=>time+=ms}
}
test('legacy rows have no fabricated IP, the full IP stays with the comment after cleanup and reopening',t=>{
  const {db,submit,reopen,advance}=setup(t)
  submit('test','::ffff:c000:201')
  submit('note','2001:db8:1234:5678:0:0:abcd:1')
  advance(365*86400000)
  reopen().sweep()
  assert.deepEqual(db.prepare('SELECT ip FROM comments ORDER BY id').all().map(c=>c.ip),[null,'192.0.2.1','2001:db8:1234:5678::abcd:1'])
  assert.equal(db.prepare('SELECT count(*) n FROM comment_events').get().n,0)
})
test('limits persist across board, post, removal and reopen, failed attempts do not extend the timer',t=>{
  const {db,submit,reopen,advance}=setup(t)
  submit('First message')
  db.exec('DELETE FROM comments')
  reopen()
  assert.throws(()=>submit('第二条','192.0.2.1','article'),{status:429,retryAfter:20})
  advance(19999)
  assert.throws(()=>submit('第二条'),{status:429,retryAfter:1})
  advance(1)
  submit('第二条')
  assert.throws(()=>submit('ＦIRST\u200B  message'),{status:429,retryAfter:580})
  assert.throws(()=>submit('\u200b'),{status:400})
  advance(580000)
  submit('First message')
})
test('IPv6 source limits share the /64, blocks apply only to the recorded address',t=>{
  const {db,submit,reopen,advance}=setup(t)
  submit('a','2001:db8::1')
  assert.throws(()=>submit('b','2001:db8::2'),{status:429})
  const guard=reopen()
  assert.throws(()=>guard.block(2,'192.0.2.3'),{status:409})
  guard.block(2,'2001:db8::1')
  const [entry]=reopen().blocks(db.prepare('SELECT ip FROM comments').all())
  assert.equal(entry.ip,'2001:db8::1')
  advance(20000)
  submit('b','2001:db8::2')
  assert.throws(()=>submit('c','2001:db8::1'),{status:429,retryAfter:86380})
  guard.unblock(entry.id)
  advance(20000)
  submit('c','2001:db8::1')
  guard.block(2,'2001:db8::1')
  advance(86400000)
  submit('d','2001:db8::1')
})
test('rolling ten-minute and daily windows use configured limits',t=>{
  const {submit,advance}=setup(t,{...defaults,commentTenMinutes:2,commentDay:3})
  submit('a')
  advance(20000)
  submit('b')
  advance(20000)
  assert.throws(()=>submit('c'),{status:429,retryAfter:560})
  advance(560000)
  submit('c')
  advance(600000)
  assert.throws(()=>submit('d'),{status:429,retryAfter:85200})
  advance(85200000)
  submit('d')
})
test('site-wide rolling minute cap covers distinct commenters',t=>{
  const {submit,advance}=setup(t)
  for(let i=1;i<=30;i++)submit('hi','192.0.2.'+i)
  assert.throws(()=>submit('hello','192.0.2.31'),{status:429,retryAfter:60})
  advance(60000)
  submit('hello','192.0.2.31')
})
