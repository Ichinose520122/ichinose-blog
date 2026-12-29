import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {pageViews} from '../analytics.mjs'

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
