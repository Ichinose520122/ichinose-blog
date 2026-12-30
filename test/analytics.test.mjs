import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {pageViews} from '../analytics.mjs'

test('visitors deduplicate across pages and restarts, then reset at Beijing midnight',()=>{
  const db=new DatabaseSync(':memory:')
  let time=Date.parse('2026-12-31T15:59:57Z')
  try{
    let tracker=pageViews(db,()=>time)
    const a='a'.repeat(32),b='b'.repeat(32)
    const visit=(id,slug)=>tracker.record(tracker.issue(slug),true,()=>true,id)
    visit(a)
    visit(a,'post')
    tracker=pageViews(db,()=>time)
    visit(a,'post')
    assert.equal(tracker.summary().todayVisitors,1)
    visit(b)
    assert.equal(tracker.summary().todayVisitors,2)
    assert.equal(tracker.summary().today,4)
    assert.equal(db.prepare('SELECT count(*) n FROM seen_visitors WHERE digest=?').get(a).n,0)
    const fresh=tracker.issue()
    time+=3000
    tracker.sweep()
    assert.equal(db.prepare('SELECT count(*) n FROM seen_visitors').get().n,0)
    assert.equal(tracker.summary().todayVisitors,0)
    tracker.record(fresh,true,()=>true,a)
    visit(a)
    const stats=tracker.summary()
    assert.equal(stats.todayVisitors,1)
    assert.equal(stats.visitorDays,3)
    assert.equal(stats.views,6)
    assert.equal(stats.visitorsSince,'2026-12-31')
    assert.deepEqual(stats.daily.map(r=>[r.day,r.n,r.visitors]),[['2026-12-31',4,2],['2027-01-01',2,1]])
  }finally{db.close()}
})

test('historical page views are retained and invalid or missing IDs do not invent visitors',()=>{
  const db=new DatabaseSync(':memory:')
  try{
    db.exec("CREATE TABLE engaged_views(day TEXT PRIMARY KEY,n INTEGER NOT NULL); INSERT INTO engaged_views VALUES('2026-02-01',19)")
    const tracker=pageViews(db,()=>Date.parse('2026-02-02T00:00:00Z'))
    for(const id of [undefined,'',42,'test','a'.repeat(33)])tracker.record(tracker.issue(),true,()=>true,id)
    const stats=tracker.summary()
    assert.equal(stats.visitorsSince,'2026-02-02')
    assert.equal(stats.todayVisitors,0)
    assert.equal(stats.visitorDays,0)
    assert.equal(stats.today,5)
    assert.equal(stats.views,24)
  }finally{db.close()}
})

test('a page confirmation expires, is single-use and counts non-article pages only once',()=>{
  const db=new DatabaseSync(':memory:')
  let time=0
  try{
    const tracker=pageViews(db,()=>time)
    const stale=tracker.issue()
    time+=30*60000
    tracker.record(stale,true)
    const old=tracker.issue()
    time+=30*60000
    const home=tracker.issue()
    tracker.sweep()
    for(const token of [old,home,home])tracker.record(token,true)
    assert.equal(db.prepare('SELECT sum(n) AS n FROM engaged_views').get().n,1)
    assert.equal(db.prepare('SELECT count(*) AS n FROM engaged_articles').get().n,0)
  }finally{db.close()}
})
