import http from 'node:http'
import {DatabaseSync,backup} from 'node:sqlite'
import {readFileSync, mkdirSync, readdirSync, statSync, unlinkSync, createReadStream, renameSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {hash,randomBytes,randomUUID,timingSafeEqual,scrypt} from 'node:crypto'
import {promisify} from 'node:util'
import {applyChange} from './admin/changes.js'
import {rss,sitemap,listed} from './publication.mjs'
import {shareCard} from './cards.mjs'
import {gallery} from './gallery.mjs'
import {mediaStore} from './media.mjs'
import {esc,initial,upgrade,summary,validate,requireThat as check,markdown,live,nowCN,visibleNote,noteDiscussion} from './model.mjs'
import {render,searchSite} from './render.mjs'
import {commentGuard} from './comment-guard.mjs'
import {isProbe,pageViews} from './analytics.mjs'
import {clientAddress,loginGuard} from './login-guard.mjs'
const root=fileURLToPath(new URL('.',import.meta.url))
const home=path.resolve(process.env.DATA_DIR||path.join(root,'data'))
const port=Number(process.env.PORT||4317), host=process.env.HOST||'127.0.0.1'
const origin=process.env.SITE_ORIGIN||'http://127.0.0.1:'+port
const secure=origin.startsWith('https://')
const local=host==='127.0.0.1'&&!process.env.SITE_ORIGIN
if(!local&&(!secure||new URL(origin).origin!==origin))throw Error('请设置完整的 HTTPS SITE_ORIGIN，末尾不加斜杠')
mkdirSync(home,{recursive:true,mode:0o700})
const file=path.join(home,'blog.sqlite')
const db=new DatabaseSync(file)
db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS site (id INTEGER PRIMARY KEY, rev INTEGER, body TEXT);
  CREATE TABLE IF NOT EXISTS article_keys(slug TEXT PRIMARY KEY,salt TEXT,hash TEXT);
  CREATE TABLE IF NOT EXISTS owner (id INTEGER PRIMARY KEY, salt TEXT, hash TEXT);
  CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY,name TEXT,type TEXT,bytes BLOB);
  CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY,slug TEXT,author TEXT,body TEXT,created TEXT,approved INTEGER DEFAULT 0);
  CREATE INDEX IF NOT EXISTS comments_by_source ON comments(slug,approved,id);
  CREATE TABLE IF NOT EXISTS note_likes(note TEXT NOT NULL,visitor TEXT NOT NULL,PRIMARY KEY(note,visitor)) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS public_comments ON comments(slug,approved,id DESC);
  CREATE TABLE IF NOT EXISTS views(day TEXT PRIMARY KEY,n INTEGER);
  CREATE TABLE IF NOT EXISTS article_views(slug TEXT PRIMARY KEY,n INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS project_visits(repo TEXT PRIMARY KEY,n INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS aliases(old TEXT PRIMARY KEY,slug TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS revisions(id INTEGER PRIMARY KEY,slug TEXT,created TEXT,kind TEXT,body TEXT);
  CREATE INDEX IF NOT EXISTS by_article ON revisions(slug,id);
  CREATE TABLE IF NOT EXISTS buffers(id TEXT PRIMARY KEY,body TEXT,updated TEXT,version TEXT);
  CREATE TABLE IF NOT EXISTS replies(id INTEGER PRIMARY KEY REFERENCES comments(id) ON DELETE CASCADE,body TEXT,created TEXT);`)
if(!db.prepare('PRAGMA table_info(buffers)').all().some(c=>c.name==='version'))
  db.exec('ALTER TABLE buffers ADD COLUMN version TEXT')
const get=(q,...a)=>db.prepare(q).get(...a),all=(q,...a)=>db.prepare(q).all(...a),run=(q,...a)=>db.prepare(q).run(...a)
run('INSERT OR IGNORE INTO site VALUES(1,1,?)',JSON.stringify(initial))
function remember(slug,post,kind){
  run('INSERT INTO revisions(slug,created,kind,body) VALUES(?,?,?,?)',slug,nowCN(),kind,JSON.stringify(post))
  run('DELETE FROM revisions WHERE slug=? AND id NOT IN (SELECT id FROM revisions WHERE slug=? ORDER BY id DESC LIMIT 30)',slug,slug)
}
function bufferVersion(id){
  return get('SELECT version FROM buffers WHERE id=?',id)?.version??null
}
let cached
function read(){
  const {rev}=get('SELECT rev FROM site WHERE id=1')
  if(cached?.rev!==rev){
    const {body}=get('SELECT body FROM site WHERE id=1')
    cached={rev,data:JSON.parse(body)}
    upgrade(cached.data)
  }
  return cached
}
const media=mediaStore(db,read,origin)
const cleanups=new Map(),grants=new Map()
const user=()=>get('SELECT * FROM owner')
const digest=async(pass,salt)=>await promisify(scrypt)(pass,salt,64,{N:32768,maxmem:64*1024**2})
const sessions=new Map(), rates=new Map()
const guard=loginGuard(db)
const commentsGuard=commentGuard(db)
const views=pageViews(db)
function password(pass){check(typeof pass==='string'&&pass.length>=12&&pass.length<=200,'密码长度应为 12 到 200 个字符')}
async function change(pass,first=false){
  password(pass)
  const salt=randomBytes(24).toString('hex'), hash=(await digest(pass,salt)).toString('hex')
  if(first)check(!user(),'已经设置过密码',409)
  run('INSERT OR REPLACE INTO owner VALUES(1,?,?)',salt,hash)
  sessions.clear()
}
async function verify(pass){
  const record=user()
  check(record&&typeof pass==='string'&&pass.length<=200&&timingSafeEqual(Buffer.from(record.hash,'hex'),await digest(pass,record.salt))&&record.hash===user().hash,'密码不正确',401)
}
if(!user()&&process.env.ADMIN_PASSWORD)await change(process.env.ADMIN_PASSWORD,true)
if(!user()&&!local)throw Error('首次部署必须设置 ADMIN_PASSWORD，至少 12 个字符')
const backups=()=>readdirSync(home).filter(f=>/^backup-\d{4}-\d\d-\d\d\.sqlite$/.test(f)).sort().reverse()
let backing
async function snapshot(){
  if(backing)return backing
  const target=path.join(home,'backup-'+nowCN().slice(0,10)+'.sqlite')
  backing=backup(db,target+'.tmp').then(()=>{
    renameSync(target+'.tmp',target)
    for(const f of backups().slice(7))unlinkSync(path.join(home,f))
    return target
  }).finally(()=>{backing=null})
  return backing
}
function maintain(){
  views.sweep()
  guard.sweep()
  commentsGuard.sweep()
  for(const [k,v] of sessions)if(v<Date.now())sessions.delete(k)
  for(const [k,v] of rates)if(v.until<Date.now())rates.delete(k)
  for(const map of [grants,cleanups])for(const [key,val] of map)if(val.until<Date.now())map.delete(key)
  if(user()&&read().data.settings.backup&&backups()[0]!=='backup-'+nowCN().slice(0,10)+'.sqlite')snapshot().catch(console.error)
}
setInterval(maintain,60000).unref()
function throttle(key,max){
  let r=rates.get(key)
  if(!r||r.until<Date.now())rates.set(key,r={count:0,until:Date.now()+60000})
  check(++r.count<=max,'操作频繁，请一分钟后再试',429)
}
async function body(req,max=8*1024*1024){
  const parts=[]; let length=0
  for await(const buf of req){length+=buf.length;check(length<=max,'请求内容过大',413);parts.push(buf)}
  return Buffer.concat(parts)
}
function parse(buf){try{const v=JSON.parse(buf);check(v&&typeof v==='object');return v}catch{check(false,'请检查数据格式')}}
const postVersion=post=>post?hash('sha256',JSON.stringify(post)):null
function sameArticle(input,state){
  return input.base!==undefined && input.base===postVersion(state.data.posts.find(p=>p.slug===input.id))
    && !get('SELECT old FROM aliases WHERE old=?',input.id)
}
function updateRelated(change,previous,data){
  const {field,from,to}=change
  check(['repo','category','tags'].includes(field)&&typeof from==='string'&&from&&typeof to==='string'&&from!==to)
  check(to.length<=(field==='repo'?80:field==='category'?40:300))
  if(field==='repo'){
    check(previous.projects.some(p=>p.repo===from)&&!data.projects.some(p=>p.repo===from))
    check(!to||(!previous.projects.some(p=>p.repo===to)&&data.projects.some(p=>p.repo===to)))
    if(to)run('UPDATE project_visits SET repo=? WHERE repo=?',to,from)
    else run('DELETE FROM project_visits WHERE repo=?',from)
  }
  for(const row of all('SELECT id,body FROM buffers')){
    const post=JSON.parse(row.body)
    if(applyChange(post,change))
      run('UPDATE buffers SET body=?,version=? WHERE id=?',JSON.stringify(post),randomUUID(),row.id)
  }
}
function info(){
  const state=read()
  const comments=all('SELECT c.*,r.body AS reply FROM comments c LEFT JOIN replies r USING(id) ORDER BY c.id DESC')
  return {...state,postVersions:Object.fromEntries(state.data.posts.map(p=>[p.slug,postVersion(p)])),now:nowCN(),media:media.list(),
    comments,commentBlocks:commentsGuard.blocks(comments),buffers:all('SELECT * FROM buffers ORDER BY updated DESC').map(x=>({...x,body:JSON.parse(x.body)})),
    stats:{views:get('SELECT sum(n) AS n FROM engaged_views').n||0,today:get('SELECT n FROM engaged_views WHERE day=?',nowCN().slice(0,10))?.n||0,
      daily:all('SELECT day,n FROM engaged_views WHERE day>=? ORDER BY day',new Date(Date.now()+28800000-29*86400000).toISOString().slice(0,10)),
      articles:all('SELECT slug,n FROM engaged_articles ORDER BY n DESC'),
      legacyViews:get('SELECT sum(n) AS n FROM views').n||0,
      legacyArticles:all('SELECT slug,n FROM article_views ORDER BY n DESC'),
      projects:all('SELECT repo,n FROM project_visits ORDER BY n DESC'),
      version:process.version,bytes:statSync(file).size+(readdirSync(home).includes('blog.sqlite-wal')?statSync(file+'-wal').size:0),backups:backups()}}
}
const types={'.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.html':'text/html; charset=utf-8'}
async function handle(req,res){
  const url=new URL(req.url,origin), route=url.pathname
  const write=req.method==='POST'
  const sid=req.headers.cookie?.match(/(?:^|;\s*)ringo=([a-f0-9]{64})(?:;|$)/)?.[1]
  const logged=()=>sessions.get(sid)>Date.now()
  const reader=req.headers.cookie?.match(/(?:^|;\s*)reader=([a-f0-9]{64})(?:;|$)/)?.[1]
  const canOpen=slug=>{
    const grant=grants.get(reader)
    return logged()||Boolean(grant&&grant.until>Date.now()&&grant.slug===slug&&grant.salt===get('SELECT salt FROM article_keys WHERE slug=?',slug)?.salt)
  }
  const openPosts=()=>read().data.posts.filter(p=>!p.locked)
  const apple=req.headers.cookie?.match(/(?:^|;\s*)apple=([a-f0-9]{64})(?:;|$)/)?.[1]
  const likeStats=ids=>{
    const rows=all(`SELECT note,count(*) AS total,max(visitor=?) AS liked FROM note_likes
      WHERE note IN (SELECT value FROM json_each(?)) GROUP BY note`,apple?hash('sha256',apple):'',JSON.stringify(ids))
    return new Map(rows.map(row=>[row.note,row]))
  }
  const ip=clientAddress(req,!local&&process.env.TRUST_PROXY==='1')
  const reply=(data,type='application/json; charset=utf-8',status=200)=>{
    res.writeHead(status,{'Content-Type':type})
    res.end(type.startsWith('application/json')?JSON.stringify(data):data)
  }
  const ok=()=>reply({ok:true})
  const cookie=(token,age)=>res.setHeader('Set-Cookie',`ringo=${token}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Strict${secure?'; Secure':''}`)
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','same-origin')
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'")
  check(write||req.method==='GET'||req.method==='HEAD','请求方法无效',405)
  if(route==='/healthz')return ok()
  check(req.headers.host===new URL(origin).host,'请使用 '+origin+' 访问',403)
  if(write)check(req.headers.origin===origin&&req.headers['x-ringo']==='1','请求来源无效',403)
  if(!write){
    if(route==='/rss.xml')return reply(rss(read().data,origin),'application/rss+xml; charset=utf-8')
    if(route==='/sitemap.xml')return reply(sitemap(read().data,origin),'application/xml; charset=utf-8')
    if(route==='/robots.txt')return reply('User-agent: *\nDisallow: /admin/\nDisallow: /api/\nSitemap: '+origin+'/sitemap.xml\n','text/plain; charset=utf-8')
    const card=route.match(/^\/share\/([a-z0-9-]+)\.jpg$/)
    if(card){
      const {data,rev}=read()
      const post=data.posts.find(p=>p.slug===card[1]&&listed(p))
      check(post,'图片不存在',404)
      const image=await shareCard(data.settings,post)
      check(rev===read().rev,'图片已更新，请重试',404)
      return reply(image,'image/jpeg')
    }
  }
  if(route==='/api/photos'&&!write){
    check(read().data.settings.showPhotos,'轮播未开启',404)
    return reply(await gallery())
  }
  if(route==='/api/session'&&!write)return reply({logged:logged(),setup:!user()&&local})
  if(route==='/api/search'&&!write){
    const {data}=read()
    check(data.settings.showSearch,'搜索未开启',404)
    return reply(searchSite({...data,posts:openPosts()},url.searchParams.get('q')||''))
  }
  if(route.startsWith('/api/')){
    if(route==='/api/page-view'&&write){
      throttle('page-view'+ip,90)
      const {token}=parse(await body(req,512))
      const {data}=read()
      views.record(token,data.settings.stats&&!logged()&&!isProbe(req.headers),
        slug=>data.posts.some(p=>p.slug===slug&&live(p)&&(!p.locked||canOpen(slug))))
      return ok()
    }
    if(route==='/api/note-like'&&write){
      throttle('apple'+ip,30)
      const {id,liked}=parse(await body(req,1024))
      check(typeof id==='string'&&typeof liked==='boolean')
      const {data}=read()
      check(data.notes.some(n=>n.id===id&&visibleNote(data.settings,n)),'动态不存在',404)
      const token=apple||randomBytes(32).toString('hex')
      const visitor=hash('sha256',token)
      if(liked){
        if(!apple)res.setHeader('Set-Cookie',`apple=${token}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure?'; Secure':''}`)
        run('INSERT OR IGNORE INTO note_likes(note,visitor) VALUES(?,?)',id,visitor)
      }else if(apple)run('DELETE FROM note_likes WHERE note=? AND visitor=?',id,visitor)
      return reply({liked,total:get('SELECT count(*) AS n FROM note_likes WHERE note=?',id).n})
    }
    if(route==='/api/project-visit'&&write){
      const {data}=read()
      if(!data.settings.stats||logged()||isProbe(req.headers))return ok()
      throttle('visits'+ip,40)
      const {repo}=parse(await body(req,1024))
      check(data.projects.some(p=>!p.hidden&&p.repo===repo),'项目不存在',404)
      run('INSERT INTO project_visits VALUES(?,1) ON CONFLICT(repo) DO UPDATE SET n=n+1',repo)
      return ok()
    }
    if(route==='/api/unlock'&&write){
      throttle('reader'+ip,6)
      const {slug,password:pass}=parse(await body(req,2048))
      check(typeof slug==='string'&&typeof pass==='string'&&pass.length<=200)
      const key=get('SELECT * FROM article_keys WHERE slug=?',slug)
      check(key&&read().data.posts.some(p=>p.slug===slug&&p.locked&&live(p))&&
        timingSafeEqual(Buffer.from(key.hash,'hex'),await digest(pass,key.salt)),'文章密码不正确',403)
      const token=randomBytes(32).toString('hex')
      grants.delete(reader)
      grants.set(token,{slug,salt:key.salt,until:Date.now()+3600000})
      res.setHeader('Set-Cookie','reader='+token+'; Path=/; Max-Age=3600; HttpOnly; SameSite=Strict'+(secure?'; Secure':''))
      return ok()
    }
    if(route==='/api/login'&&write){
      throttle('login'+ip,12)
      const input=parse(await body(req,2048))
      await guard.verify(ip,async()=>{
        if(input.setup){check(local&&!user(),'已完成初始化',409);await change(input.password,true)}
        else await verify(input.password)
      })
      if(sid){sessions.delete(sid);cleanups.delete(sid)}
      const token=randomBytes(32).toString('hex')
      sessions.set(token,Date.now()+43200000);cookie(token,43200);return ok()
    }
    if(route==='/api/comment'&&write){
      throttle('comment'+ip,5)
      const {slug,author,body:text,website}=parse(await body(req,8192))
      check(!website,'留言表单无效')
      const {data}=read()
      check(typeof slug==='string')
      const s=data.settings
      const allowed=slug==='@guestbook'?s.guestbook:
        slug.startsWith('@note:')?data.notes.some(n=>n.id===slug.slice(6)&&visibleNote(s,n)&&noteDiscussion(s,n)):
        s.comments&&data.posts.some(p=>p.slug===slug&&live(p)&&p.allowComments&&(!p.locked||canOpen(slug)))
      check(allowed,'留言未开放',403)
      check(typeof author==='string'&&author.trim()&&author.length<=40&&typeof text==='string'&&text.trim()&&text.length<=1000,'请检查昵称和留言内容')
      commentsGuard.submit({address:ip,slug,author,text,settings:data.settings})
      return ok()
    }
    check(logged(),'请重新登录',401)
    if(route==='/api/state'&&!write)return reply(info())
    if(route==='/api/history'&&!write){
      const slug=url.searchParams.get('slug')
      return reply(all("SELECT id,kind,created,json_extract(body,'$.title') AS title FROM revisions WHERE slug=? ORDER BY id DESC",slug))
    }
    if(route==='/api/version'&&!write){
      const item=get('SELECT body FROM revisions WHERE id=? AND slug=?',url.searchParams.get('id'),url.searchParams.get('slug'))
      check(item,'版本不存在',404)
      return reply(JSON.parse(item.body))
    }
    check(write,'请求方法无效',405)
    if(route==='/api/backup'){
      const f=await snapshot()
      res.setHeader('Content-Disposition','attachment; filename="ringo-'+nowCN().slice(0,10)+'.sqlite"')
      res.setHeader('Content-Type','application/octet-stream')
      return createReadStream(f).on('error',()=>res.destroy()).pipe(res)
    }
    const buf=await body(req,route==='/api/upload'?12*1024*1024:8*1024*1024)
    check(logged(),'请重新登录',401)
    if(route==='/api/upload'){
      const name=(url.searchParams.get('name')||'图片').slice(0,160)
      const keep=url.searchParams.has('keep')?url.searchParams.get('keep')==='1':read().data.settings.keepOriginal
      return reply(await media.upload(buf,name,keep,logged))
    }
    const input=parse(buf)
    switch(route){
      case '/api/logout':sessions.delete(sid);cleanups.delete(sid);cookie('',0);return ok()
      case '/api/password':
        await guard.verify(ip,async()=>{check(logged(),'请重新登录',401);await verify(input.current);await change(input.password)})
        cookie('',0);return ok()
      case '/api/preview':check(typeof input.body==='string'&&input.body.length<=300000);return reply({html:markdown(input.body),intro:summary(input.body)})
      case '/api/page-preview':{
        const draft=structuredClone(read().data)
        const p={...input.article,status:'published',locked:false}
        p.title=p.title?.trim()||'未命名文章'
        p.publishAt=p.publishAt||nowCN()
        const index=draft.posts.findIndex(o=>o.slug===input.id)
        if(index<0)draft.posts.unshift(p)
        else draft.posts[index]=p
        validate(draft,id=>get('SELECT id FROM media WHERE id=?',id))
        return reply({html:render('/'+p.slug+'.html',draft,()=>[],new URLSearchParams(),origin)})
      }
      case '/api/checkpoint':{
        check(typeof input.id==='string'&&/^[a-z0-9-]{1,100}$/.test(input.id))
        check(input.post&&typeof input.post.title==='string'&&typeof input.post.body==='string'&&buf.length<1500000)
        remember(input.id,input.post,'恢复前')
        return ok()
      }
      case '/api/buffer':{
        check(typeof input.id==='string'&&/^[a-z0-9-]{1,100}$/.test(input.id))
        const conflict=bufferVersion(input.id)!==(input.version??null)
        if(input.post){
          check(buf.length<1500000&&typeof input.post.body==='string'&&typeof input.post.title==='string','暂存内容无效或过大')
          const slug=get('SELECT slug FROM aliases WHERE old=?',input.id)?.slug||input.id
          if(conflict||(input.rev!==read().rev&&!sameArticle(input,read()))){
            remember(slug,input.post,'冲突副本')
            return reply({error:'其他窗口已保存，本次内容已存到历史版本。刷新后可恢复。',conflict:true,slug},'application/json',409)
          }
          const version=randomUUID()
          run('INSERT OR REPLACE INTO buffers(id,body,updated,version) VALUES(?,?,?,?)',input.id,JSON.stringify(input.post),nowCN(),version)
          return reply({version})
        }
        check(!conflict,'暂存已变化，请刷新后再操作',409)
        run('DELETE FROM buffers WHERE id=?',input.id)
        return ok()
      }
      case '/api/moderate':{
        check(Number.isInteger(input.id))
        if(input.action==='block')commentsGuard.block(input.id,input.ip)
        else if(input.action==='unblock')commentsGuard.unblock(input.id)
        else if(input.action==='reply'){
          check(typeof input.text==='string'&&input.text.length<=1000&&get('SELECT id FROM comments WHERE id=?',input.id),'请检查回复内容')
          if(input.text.trim())run('INSERT OR REPLACE INTO replies VALUES(?,?,?)',input.id,input.text.trim(),nowCN())
          else run('DELETE FROM replies WHERE id=?',input.id)
        }else if(input.action==='delete')run('DELETE FROM comments WHERE id=?',input.id)
        else{
          check(['approve','hide'].includes(input.action),'未知的留言操作')
          run('UPDATE comments SET approved=? WHERE id=?',input.action==='approve'?1:0,input.id)
        }
        return ok()
      }
      case '/api/cleanup-preview':{
        const rows=media.list().filter(m=>!m.refs.length&&(!input.id||input.id===m.id))
        check(!input.id||rows.length,'图片仍被使用或已删除',409)
        const token=randomUUID()
        cleanups.set(sid,{token,ids:new Set(rows.map(m=>m.id)),until:Date.now()+300000})
        return reply({rows,token})
      }
      case '/api/remove-image':{
        const plan=cleanups.get(sid)
        check(plan&&plan.token===input.token&&plan.until>Date.now()&&Array.isArray(input.ids)&&input.ids.length&&input.ids.every(id=>plan.ids.has(id)),'请重新预览待删除的图片',409)
        cleanups.delete(sid)
        media.remove(input.ids)
        return ok()
      }
      case '/api/save':{
        const previous=read()
        // Only merge a single, unchanged article into the latest site snapshot.
        if(input.article){
          check(typeof input.id==='string'&&/^[a-z0-9-]{1,100}$/.test(input.id)&&input.id===input.buffer&&!input.change)
          check(sameArticle(input,previous),'文章已变化，请刷新后处理版本冲突',409)
          input.data=structuredClone(previous.data)
          const index=input.data.posts.findIndex(p=>p.slug===input.id)
          if(index===-1)input.data.posts.unshift(input.article)
          else input.data.posts[index]=input.article
          input.rename={old:input.id,next:input.article.slug}
        }else check(previous.rev===input.rev,'另一窗口已更新内容。请复制当前修改，再刷新页面',409)
        validate(input.data,id=>get('SELECT id FROM media WHERE id=?',id))
        const secret=input.access
        let newKey
        if(secret){
          check(typeof secret.slug==='string'&&input.data.posts.some(p=>p.slug===secret.slug&&p.locked),'请确认密码文章地址')
          check(typeof secret.pass==='string'&&secret.pass.length>=8&&secret.pass.length<=200,'文章密码长度应为 8 到 200 个字符')
          const salt=randomBytes(24).toString('hex')
          newKey={salt,hash:(await digest(secret.pass,salt)).toString('hex')}
          check(logged()&&previous.rev===read().rev,'会话或内容已变化，请刷新',409)
        }
        if(input.buffer)check(bufferVersion(input.buffer)===(input.version??null),'暂存已变化，请先保存暂存并处理版本冲突',409)
        const rename=input.rename
        const changed=rename&&previous.data.posts.some(p=>p.slug===rename.old)&&rename.old!==rename.next
        for(const p of input.data.posts){
          check(!get('SELECT old FROM aliases WHERE old=?',p.slug),'这个地址已用于历史文章跳转')
          if(!previous.data.posts.some(old=>old.slug===p.slug)&&p.slug!==input.buffer)
            check(!get('SELECT id FROM buffers WHERE id=?',p.slug),'该地址有未提交的暂存，请更换地址')
        }
        const serialized=JSON.stringify(input.data)
        check(Buffer.byteLength(serialized)<7900000,'文章及设置总量超过当前限制')
        db.exec('BEGIN IMMEDIATE')
        try{
          // Reusing a retired identifier must not attribute its historical clicks to a new project.
          for(const project of input.data.projects){
            if(!previous.data.projects.some(p=>p.repo===project.repo))
              run('DELETE FROM project_visits WHERE repo=?',project.repo)
          }
          if(input.change)updateRelated(input.change,previous.data,input.data)
          run('UPDATE site SET rev=rev+1,body=? WHERE id=1',serialized)
          const remainingNotes=new Set(input.data.notes.map(n=>n.id))
          for(const n of previous.data.notes)if(!remainingNotes.has(n.id)){
            run('DELETE FROM comments WHERE slug=?','@note:'+n.id)
            run('DELETE FROM note_likes WHERE note=?',n.id)
          }
          if(input.buffer)run('DELETE FROM buffers WHERE id=?',input.buffer)
          for(const p of previous.data.posts){
            const slug=changed&&rename.old===p.slug?rename.next:p.slug
            const next=input.data.posts.find(a=>a.slug===slug)
            if(!next){
              run('DELETE FROM article_views WHERE slug=?',p.slug)
              run('DELETE FROM engaged_articles WHERE slug=?',p.slug)
              run('DELETE FROM article_keys WHERE slug=?',p.slug)
              run('DELETE FROM comments WHERE slug=?',p.slug)
              run('DELETE FROM aliases WHERE slug=?',p.slug)
              run('DELETE FROM revisions WHERE slug=?',p.slug)
              continue
            }
            if(slug!==p.slug){
              run('UPDATE article_views SET slug=? WHERE slug=?',slug,p.slug)
              run('UPDATE engaged_articles SET slug=? WHERE slug=?',slug,p.slug)
              run('UPDATE article_keys SET slug=? WHERE slug=?',slug,p.slug)
              run('UPDATE comments SET slug=? WHERE slug=?',slug,p.slug)
              run('UPDATE revisions SET slug=? WHERE slug=?',slug,p.slug)
              run('UPDATE aliases SET slug=? WHERE slug=?',slug,p.slug)
              run('INSERT INTO aliases VALUES(?,?)',p.slug,slug)
            }
            if(JSON.stringify(next)!==JSON.stringify(p))remember(slug,p,'修改前')
          }
          if(newKey)run('INSERT OR REPLACE INTO article_keys VALUES(?,?,?)',secret.slug,newKey.salt,newKey.hash)
          for(const post of input.data.posts){
            if(!post.locked)run('DELETE FROM article_keys WHERE slug=?',post.slug)
            else check(get('SELECT slug FROM article_keys WHERE slug=?',post.slug),'请设置文章密码')
          }
          if(input.buffer&&rename&&input.buffer!==rename.next)
            run('UPDATE revisions SET slug=? WHERE slug=?',rename.next,input.buffer)
          db.exec('COMMIT')
        }catch(err){db.exec('ROLLBACK');throw err}
        return reply(info())
      }
      default:check(false,'接口不存在',404)
    }
  }
  if(route==='/admin'){res.writeHead(302,{Location:'/admin/'});return res.end()}
  const asset=route==='/admin/'?'/admin/index.html':route
  if(/^\/(?:admin|assets)\/[\w-]+\.(?:js|css|svg|webp|html)$/.test(asset)){
    let content
    try{content=readFileSync(path.join(root,asset))}catch{check(false,'文件不存在',404)}
    if(asset==='/admin/index.html')content=content.toString().replace('<title>管理后台</title>',()=>'<title>'+esc(read().data.settings.site)+' · 管理后台</title>')
    if(asset.startsWith('/assets/')&&/\.(webp|svg)$/.test(asset))res.setHeader('Cache-Control','public,max-age=86400')
    return reply(content,types[path.extname(asset)])
  }
  if(route.startsWith('/media/')){
    const variant=url.searchParams.get('variant')
    const image=await media.serve(route.slice(7),variant,logged,canOpen)
    res.setHeader('Cache-Control','private,no-store')
    res.setHeader('Vary','Cookie')
    if(variant==='original')res.setHeader('Content-Disposition','attachment; filename="original.'+image.type.split('/')[1]+'"')
    return reply(image.bytes,image.type)
  }
  const {data}=read()
  if(route.endsWith('.html')){
    const target=get('SELECT slug FROM aliases WHERE old=?',route.slice(1,-5))
    if(target&&data.posts.some(p=>p.slug===target.slug&&live(p))){
      res.writeHead(301,{Location:'/'+target.slug+'.html'+url.search})
      return res.end()
    }
  }
  const protectedPost=data.posts.find(p=>p.locked&&live(p)&&route==='/'+p.slug+'.html')
  const posts=openPosts()
  if(protectedPost&&canOpen(protectedPost.slug))posts.push(protectedPost)
  const lockedSlug=protectedPost&&!posts.includes(protectedPost)?protectedPost.slug:''
  const track=req.method==='GET'&&data.settings.stats&&!logged()&&!lockedSlug&&!isProbe(req.headers)
  const html=render(route,{...data,posts,lockedSlug,issueView:track?views.issue:null},(sources,limit=-1,offset=0)=>all(
    `SELECT c.id,c.slug,c.author,c.body,c.created,r.body AS reply,r.created AS replied
     FROM comments c LEFT JOIN replies r USING(id)
     WHERE c.approved=1 AND c.slug IN (SELECT value FROM json_each(?))
     ORDER BY c.id DESC LIMIT ? OFFSET ?`,
    JSON.stringify(Array.isArray(sources)?sources:[sources]),limit,offset),url.searchParams,origin,likeStats)
  if(!html)return reply('<meta charset="utf-8"><p>页面不存在。<a href="/">返回首页</a></p>',types['.html'],404)
  return reply(html,types['.html'])
}
http.createServer((req,res)=>handle(req,res).catch(err=>{
  if(!err.status)console.error(err)
  if(res.headersSent)return res.destroy()
  if(err.status===429)res.setHeader('Retry-After',String(err.retryAfter||60))
  res.writeHead(err.status||500,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify({error:err.status?err.message:'保存或读取失败，请检查服务器日志'}))
})).listen(port,host,()=>console.log('Ringo Blog '+origin+'/admin/'))
