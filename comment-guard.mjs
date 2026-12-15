import {createHmac,randomBytes} from 'node:crypto'
import {SocketAddress,isIPv6} from 'node:net'
import {requireThat as check,nowCN} from './model.mjs'

const minute=60000, hour=60*minute, day=24*hour

function canonical(address){
  if(!isIPv6(address))return address
  return new SocketAddress({address,family:'ipv6'}).address.replace(/^::ffff:(?=\d+\.)/,'')
}

// Group IPv6 privacy addresses for rate limits only. Retain the exact IP on the comment.
function network(ip){
  if(!isIPv6(ip))return ip
  const [head,tail]=ip.split('::')
  const left=head?head.split(':'):[]
  const right=tail?tail.split(':'):[]
  return [...left,...Array(8-left.length-right.length).fill('0'),...right].slice(0,4).join(':')+'::/64'
}
function wait(ms,message='留言过于频繁'){
  const retryAfter=Math.max(1,Math.ceil(ms/1000))
  throw Object.assign(Error(message+'，请在 '+retryAfter+' 秒后重试'),{status:429,retryAfter})
}

export function commentGuard(db,now=Date.now){
  if(!db.prepare('PRAGMA table_info(comments)').all().some(column=>column.name==='ip'))
    db.exec('ALTER TABLE comments ADD COLUMN ip TEXT')
  db.exec(`CREATE TABLE IF NOT EXISTS comment_keys(id INTEGER PRIMARY KEY,secret BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS comment_events(source TEXT NOT NULL,digest TEXT NOT NULL,at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS recent_comments ON comment_events(at);
    CREATE INDEX IF NOT EXISTS source_comments ON comment_events(source,at);
    CREATE TABLE IF NOT EXISTS comment_blocks(id INTEGER PRIMARY KEY,source TEXT UNIQUE NOT NULL,until_ms INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS comments_by_ip ON comments(ip);`)
  db.prepare('INSERT OR IGNORE INTO comment_keys VALUES(1,?)').run(randomBytes(32))
  const key=db.prepare('SELECT secret FROM comment_keys WHERE id=1').get().secret
  const hash=value=>createHmac('sha256',key).update(value).digest('hex')
  const blocked=db.prepare('SELECT until_ms FROM comment_blocks WHERE source=?')
  const recent=db.prepare('SELECT at,digest FROM comment_events WHERE source=? AND at>? ORDER BY at DESC')
  const global=db.prepare('SELECT at FROM comment_events WHERE at>? ORDER BY at DESC LIMIT 300')
  const mark=db.prepare('INSERT INTO comment_events VALUES(?,?,?)')
  const insert=db.prepare('INSERT INTO comments(slug,author,body,created,ip) VALUES(?,?,?,?,?)')
  function sweep(){
    const t=now()
    db.prepare('DELETE FROM comment_events WHERE at<=?').run(t-day)
    db.prepare('DELETE FROM comment_blocks WHERE until_ms<=?').run(t)
  }
  sweep()
  function submit({address,slug,author,text,settings}){
    const ip=canonical(address),t=now()
    const normalized=text.normalize('NFKC').toLowerCase().replace(/[\p{White_Space}\p{Cf}\uFE00-\uFE0F]/gu,'')
    check(normalized&&author.replace(/[\p{White_Space}\p{Cf}]/gu,''),'请填写昵称和留言内容')
    const source=hash(network(ip)),digest=hash(normalized)
    db.exec('BEGIN IMMEDIATE')
    try{
      const ban=blocked.get(hash(ip))
      if(ban?.until_ms>t)wait(ban.until_ms-t,'该地址暂时无法留言')
      const rows=recent.all(source,t-day)
      const duplicate=rows.find(row=>row.digest===digest&&row.at>t-10*minute)
      if(duplicate)wait(duplicate.at+10*minute-t,'相同内容已经提交')
      const site=global.all(t-hour)
      const until=Math.max(
        (rows[0]?.at??-day)+settings.commentGap*1000,
        (rows[settings.commentTenMinutes-1]?.at??-day)+10*minute,
        (rows[settings.commentDay-1]?.at??-day)+day,
        (site[29]?.at??-day)+minute,
        (site[299]?.at??-day)+hour
      )
      if(until>t)wait(until-t)
      insert.run(slug,author.trim(),text.trim(),nowCN(),ip)
      mark.run(source,digest,t)
      db.exec('COMMIT')
    }catch(error){db.exec('ROLLBACK');throw error}
  }
  function block(id,ip){
    const row=db.prepare('SELECT ip FROM comments WHERE id=?').get(id)
    check(row?.ip&&row.ip===ip,'留言地址已变化或未记录，请刷新',409)
    db.prepare('INSERT INTO comment_blocks(source,until_ms) VALUES(?,?) ON CONFLICT(source) DO UPDATE SET until_ms=excluded.until_ms')
      .run(hash(row.ip),now()+day)
  }
  function unblock(id){
    db.prepare('DELETE FROM comment_blocks WHERE id=?').run(id)
  }
  function blocks(comments){
    const list=db.prepare('SELECT id,source,until_ms FROM comment_blocks WHERE until_ms>? ORDER BY until_ms DESC').all(now())
    if(!list.length)return []
    const addresses=new Map()
    for(const {ip} of comments)if(ip)addresses.set(hash(ip),ip)
    return list.map(({id,source,until_ms})=>({id,ip:addresses.get(source),until:until_ms}))
  }
  return {submit,sweep,block,unblock,blocks}
}
