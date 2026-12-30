import {hash,randomUUID} from 'node:crypto'

const dayCN=time=>new Date(time+8*3600000).toISOString().slice(0,10)

// A document request alone must never change the counters.
export function isProbe(headers){
  const purpose=[headers.purpose,headers['sec-purpose'],headers['x-purpose'],headers['x-moz']].join(' ')
  return /prefetch|preview|prerender/i.test(purpose)||
    /bot\b|spider|crawler|preview|slurp|uptime|monitor|healthcheck|headless|lighthouse|curl\/|wget\/|python-requests|go-http-client|facebookexternalhit/i.test(headers['user-agent']||'')
}

export function pageViews(db,now=Date.now){
  // Keep the previous request counters intact. They cannot be filtered retroactively.
  db.exec(`CREATE TABLE IF NOT EXISTS engaged_views(day TEXT PRIMARY KEY,n INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS engaged_articles(slug TEXT PRIMARY KEY,n INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS daily_visitors(day TEXT PRIMARY KEY,n INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS seen_visitors(day TEXT NOT NULL,digest TEXT NOT NULL,PRIMARY KEY(day,digest)) WITHOUT ROWID;`)
  const daily=db.prepare('INSERT INTO engaged_views VALUES(?,1) ON CONFLICT(day) DO UPDATE SET n=n+1')
  const article=db.prepare('INSERT INTO engaged_articles VALUES(?,1) ON CONFLICT(slug) DO UPDATE SET n=n+1')
  const seen=db.prepare('INSERT OR IGNORE INTO seen_visitors VALUES(?,?)')
  const unique=db.prepare('INSERT INTO daily_visitors VALUES(?,1) ON CONFLICT(day) DO UPDATE SET n=n+1')
  const expire=db.prepare('DELETE FROM seen_visitors WHERE day<?')
  // A zero on the first day distinguishes the launch date from unmeasured history.
  db.prepare('INSERT OR IGNORE INTO daily_visitors VALUES(?,0)').run(dayCN(now()))
  expire.run(dayCN(now()))
  const pending=new Map()
  function sweep(){
    const time=now()
    expire.run(dayCN(time))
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
  function record(token,enabled,canRead,visitor){
    const item=pending.get(token)
    if(!item)return
    pending.delete(token)
    const time=now()
    if(!enabled||item.expires<=time||(item.slug&&!canRead(item.slug)))return
    const day=dayCN(time)
    db.exec('BEGIN IMMEDIATE')
    try{
      daily.run(day)
      if(typeof visitor==='string'&&/^[0-9a-f]{32}$/.test(visitor)){
        const digest=hash('sha256',day+visitor)
        if(seen.run(day,digest).changes)unique.run(day)
      }
      if(item.slug)article.run(item.slug)
      db.exec('COMMIT')
    }catch(err){db.exec('ROLLBACK');throw err}
  }
  function summary(){
    const time=now(),today=dayCN(time)
    const daily=db.prepare(`SELECT v.day,v.n,coalesce(u.n,0) AS visitors
      FROM engaged_views v LEFT JOIN daily_visitors u ON v.day=u.day
      WHERE v.day BETWEEN ? AND ? ORDER BY v.day`).all(dayCN(time-29*86400000),today)
    const current=daily.find(row=>row.day===today)
    const {since,total}=db.prepare('SELECT min(day) AS since,sum(n) AS total FROM daily_visitors').get()
    return {daily,views:db.prepare('SELECT coalesce(sum(n),0) AS n FROM engaged_views').get().n,
      today:current?.n||0,todayVisitors:current?.visitors||0,visitorDays:total,visitorsSince:since}
  }
  return {issue,record,sweep,summary}
}
