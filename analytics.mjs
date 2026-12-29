import {randomUUID} from 'node:crypto'
import {nowCN} from './model.mjs'

// A document request alone must never change the counters.
export function isProbe(headers){
  const purpose=[headers.purpose,headers['sec-purpose'],headers['x-purpose'],headers['x-moz']].join(' ')
  return /prefetch|preview|prerender/i.test(purpose)||
    /bot\b|spider|crawler|preview|slurp|uptime|monitor|healthcheck|headless|lighthouse|curl\/|wget\/|python-requests|go-http-client|facebookexternalhit/i.test(headers['user-agent']||'')
}

export function pageViews(db,now=Date.now){
  // Keep the previous request counters intact. They cannot be filtered retroactively.
  db.exec(`CREATE TABLE IF NOT EXISTS engaged_views(day TEXT PRIMARY KEY,n INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS engaged_articles(slug TEXT PRIMARY KEY,n INTEGER NOT NULL);`)
  const daily=db.prepare('INSERT INTO engaged_views VALUES(?,1) ON CONFLICT(day) DO UPDATE SET n=n+1')
  const article=db.prepare('INSERT INTO engaged_articles VALUES(?,1) ON CONFLICT(slug) DO UPDATE SET n=n+1')
  const pending=new Map()
  function sweep(){
    const time=now()
    for(const [key,item] of pending){
      if(item.expires>time)break
      pending.delete(key)
    }
  }
  function issue(slug){
    const token=randomUUID()
    if(pending.size>=10000)pending.delete(pending.keys().next().value)
    pending.set(token,{slug,expires:now()+30*60000})
    return token
  }
  function record(token,enabled,canRead){
    const item=pending.get(token)
    if(!item)return
    pending.delete(token)
    if(!enabled||item.expires<=now()||(item.slug&&!canRead(item.slug)))return
    db.exec('BEGIN IMMEDIATE')
    try{
      daily.run(nowCN().slice(0,10))
      if(item.slug)article.run(item.slug)
      db.exec('COMMIT')
    }catch(err){db.exec('ROLLBACK');throw err}
  }
  return {issue,record,sweep}
}
