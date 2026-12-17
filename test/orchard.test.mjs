import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {createServer} from 'node:net'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {initial,validate,upgrade} from '../model.mjs'
import {render,searchSite} from '../render.mjs'
import {photoList} from '../gallery.mjs'

test('legacy about text tracks the site name and custom bios survive',()=>{
  const data=structuredClone(initial)
  data.settings.site='林檎的苹果园'
  data.settings.about='这里是林檎手记，一个记录个人项目和游戏日常的小站。'
  delete data.notes
  upgrade(data)
  assert.match(render('/about.html',data),/这里是林檎的苹果园/)
  data.settings.about='我的手写介绍'
  upgrade(data)
  assert.equal(data.settings.about,'我的手写介绍')
})
test('the notes page, updates and search publish only visible notes',()=>{
  const data=structuredClone(initial)
  const note={id:'a',publishAt:'2020-02-01T11:10',body:'公开的碎碎念',repo:'fiora',hidden:false}
  data.notes=[note,{...note,id:'b',body:'保密一',hidden:true},{...note,id:'c',body:'保密二',publishAt:'2099-01-01T13:00'}]
  data.settings.updateLimit=6
  validate(data)
  for(const url of ['/','/notes']){
    assert.match(render(url,data),/公开的碎碎念/)
    assert.doesNotMatch(render(url,data),/保密/)
  }
  assert.equal(searchSite(data,'保密').length,0)
  data.settings.showNotes=false
  assert.equal(render('/notes',data),null)
  assert.equal(searchSite(data,'公开的碎碎念').length,0)
  data.settings.showPhotos=false
  assert.doesNotMatch(render('/',data),/roco\.nekopara\.cc/)
})
test('guestbook button is in the header outside the collapsible menu when enabled',()=>{
  const data=structuredClone(initial)
  data.settings.nav.push({name:'留言板',url:'/guestbook'})
  const empty=render('/',data)
  const header=empty.match(/<header>[\s\S]*?<\/header>/)[0]
  assert.equal(header.match(/href="\/guestbook"/g).length,1)
  assert.match(header,/<\/nav>[\s\S]*class="guestbook-entry" href="\/guestbook"[\s\S]*留言板[\s\S]*class="admin-entry"/)
  assert.doesNotMatch(empty,/guestbook-card/)
  assert.match(render('/guestbook',data),/class="guestbook-entry" href="\/guestbook" aria-current="page"/)
  const html=render('/index.html',data,(slugs,limit)=>{
    assert.deepEqual(slugs,['@guestbook'])
    assert.equal(limit,3)
    return [{id:4,slug:'@guestbook',created:'2026-12-17T09:00',author:'<访客>',body:'<script>hi</script>',ip:'192.0.2.9'}]
  })
  assert.match(html,/id="articles"[\s\S]*class="updates"[\s\S]*guestbook-card[\s\S]*href="\/comments"/)
  assert.match(html,/&lt;访客&gt;[\s\S]*&lt;script&gt;hi/)
  assert.doesNotMatch(html,/192\.0\.2\.9|<script>hi/)
  data.settings.guestbook=false
  assert.doesNotMatch(render('/',data,()=>assert.fail('unexpected query')),/guestbook-card|href="\/guestbook"/)
})
test('homepage only requests comments from public sources with comments enabled',()=>{
  const data=structuredClone(initial)
  data.settings.comments=true
  data.settings.guestbook=false
  const [a,b,c]=data.posts
  a.status='draft'
  b.allowComments=false
  const html=render('/',data,slugs=>{
    assert.deepEqual(slugs,[c.slug])
    return [{id:2,slug:c.slug,created:'2026-12-17T11:30',author:'访客',body:'公开文章评论',reply:'谢谢留言'}]
  })
  assert.ok(html.includes('/'+c.slug+'.html#message-2'))
  assert.match(html,/公开文章评论[\s\S]*谢谢留言/)
  assert.doesNotMatch(html,/href="\/guestbook"/)
  c.status='scheduled'
  c.publishAt='2099-01-01T00:00'
  assert.doesNotMatch(render('/',data,()=>assert.fail('no live sources')),/guestbook-card/)
})
test('recent comment settings migrate, filter and fall back when the album is hidden',()=>{
  const data=structuredClone(initial)
  delete data.settings.recentCommentLimit
  upgrade(data)
  const s=data.settings
  assert.equal(s.recentCommentLimit,3)
  for(const invalid of [{recentCommentLimit:0},{recentCommentLimit:11},{recentCommentLimit:2.5},{recentCommentPosition:'top'},{recentCommentSource:'private'}]){
    assert.throws(()=>validate({...data,settings:{...s,...invalid}}))
  }
  Object.assign(s,{comments:true,recentCommentPosition:'album',recentCommentSource:'guestbook',recentCommentLimit:1})
  validate(data)
  const getBoard=(slugs,limit)=>{
    assert.deepEqual(slugs,['@guestbook'])
    assert.equal(limit,1)
    return [{id:1,slug:'@guestbook',author:'🍎访客',body:'好看',reply:'谢谢',created:'2026-12-17T12:34'}]
  }
  const side=render('/',data,getBoard)
  assert.match(side,/guestbook-card[\s\S]*comment-avatar[^>]*>🍎<\/span>[\s\S]*recent-reply[\s\S]*来自 独立留言板[\s\S]*<\/aside>/)
  Object.assign(s,{showPhotos:false,showCommentAvatar:false,showCommentReply:false,showCommentSource:false})
  const fallback=render('/',data,getBoard)
  assert.match(fallback,/class="updates"[\s\S]*guestbook-card[\s\S]*\/guestbook#message-1/)
  assert.doesNotMatch(fallback,/comment-avatar|recent-reply|来自 独立留言板/)
  s.recentCommentSource='posts'
  render('/',data,slugs=>{
    assert.ok(slugs.length>0&&!slugs.includes('@guestbook'))
    return []
  })
  s.showRecentComments=false
  assert.doesNotMatch(render('/',data,()=>assert.fail('disabled')),/guestbook-card/)
  assert.equal(render('/comments',data),null)
})
test('gallery exposes only the public thumbnail, label and photo link',()=>{
  const id=randomUUID()
  assert.deepEqual(photoList([{id,title:'湖边',friendComments:[1],url:'https://example.org'},{id:'bad'}]),[
    {src:'https://roco.nekopara.cc/gallery/'+id+'?variant=thumbnail',label:'湖边',href:'https://roco.nekopara.cc/?photo='+id}
  ])
})
test('old auto-generated summaries refresh while custom summaries stay intact',()=>{
  const data=structuredClone(initial)
  const [a,b]=data.posts
  a.intro=a.body.slice(0,100)
  const original=b.intro
  upgrade(data)
  a.body=b.body='## 标题\n\n**正文**'
  validate(data)
  assert.equal(a.intro,'标题 正文')
  assert.equal(b.intro,original)
})

test('migrate a legacy database, guard concurrent drafts, redirect live articles and moderate guestbook',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'orchard-test-'))
  const db=new DatabaseSync(join(dir,'blog.sqlite'))
  db.exec('CREATE TABLE buffers(id TEXT PRIMARY KEY,body TEXT,updated TEXT)')
  db.close()
  const probe=createServer().listen(0,'127.0.0.1')
  await once(probe,'listening')
  const port=probe.address().port
  await new Promise(resolve=>probe.close(resolve))
  const origin='http://127.0.0.1:'+port
  const server=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),
    env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,SITE_ORIGIN:'',ADMIN_PASSWORD:''},
    stdio:['ignore','pipe','inherit'],windowsHide:true})
  const exit=once(server,'exit')
  t.after(async()=>{
    server.kill()
    await exit
    rmSync(dir,{recursive:true,force:true,maxRetries:3})
  })
  await Promise.race([once(server.stdout,'data'),exit.then(()=>{throw Error('Server stopped')})])
  let cookie=''
  async function api(name,payload,status=200){
    const res=await fetch(origin+'/api/'+name,{method:payload?'POST':'GET',
      headers:{cookie,origin,'X-Ringo':'1','Content-Type':'application/json'},body:JSON.stringify(payload)})
    if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
    const result=await res.json()
    assert.equal(res.status,status,JSON.stringify(result.error))
    return result
  }
  const page=async path=>fetch(origin+path,{redirect:'manual'})
  await api('history?slug=a',undefined,401)
  await api('login',{setup:true,password:randomUUID()})
  let {data,rev}=await api('state')
  const first=data.posts[0],id=first.slug
  const {version}=await api('buffer',{id,post:{...first,body:'A'},rev})
  assert.equal((await api('buffer',{id,post:{...first,body:'B'},rev},409)).conflict,true)
  assert.equal((await api('state')).buffers[0].body.body,'A')
  const [conflict]=await api('history?slug='+id)
  assert.equal((await api('version?slug='+id+'&id='+conflict.id)).body,'B')
  await api('save',{data,rev,buffer:id},409)
  first.slug='renamed'
  ;({data,rev}=await api('save',{data,rev,buffer:id,version,rename:{old:id,next:first.slug}}))
  data.posts[0].slug='new-name'
  ;({data,rev}=await api('save',{data,rev,rename:{old:'renamed',next:'new-name'}}))
  const redirect=await page('/'+id+'.html')
  assert.equal(redirect.status,301)
  assert.equal(redirect.headers.get('location'),'/new-name.html')
  assert.equal((await api('history?slug=new-name')).length,3)
  data.posts[0].status='draft'
  ;({data,rev}=await api('save',{data,rev}))
  assert.equal((await page('/'+id+'.html')).status,404)
  await api('comment',{slug:'@guestbook',author:'路人',body:'一条留言',ip:'192.0.2.42'})
  const saved=await api('state')
  assert.equal(saved.comments[0].ip,'127.0.0.1')
  await api('comment',{slug:'@guestbook',author:'另一个名字',body:'另一个内容'},429)
  await api('moderate',{id:1,ip:saved.comments[0].ip,action:'block'})
  const [ban]=(await api('state')).commentBlocks
  assert.equal(ban.ip,saved.comments[0].ip)
  await api('moderate',{id:ban.id,action:'unblock'})
  await api('moderate',{action:'reply',text:'欢迎回来',id:1})
  assert.doesNotMatch(await (await page('/guestbook')).text(),/一条留言|欢迎回来/)
  assert.doesNotMatch(await (await page('/')).text(),/一条留言/)
  await api('moderate',{action:'approve',id:1})
  const board=await (await page('/guestbook')).text()
  assert.match(board,/欢迎回来/)
  assert.match(await (await page('/')).text(),/一条留言/)
  assert.doesNotMatch(board.replaceAll(origin+'/assets/','/assets/'),/127\.0\.0\.1|192\.0\.2\.42/)
  data.settings.comments=true
  ;({data,rev}=await api('save',{data,rev}))
  const gallery=data.posts.find(p=>p.slug==='roco-gallery')
  const fixture=new DatabaseSync(join(dir,'blog.sqlite'))
  try{
    const insert=fixture.prepare("INSERT INTO comments(slug,author,body,approved,created,ip) VALUES(?,'访客',?,?,'2026-12-17T12:34','192.0.2.98')")
    insert.run(gallery.slug,'相册评论',1)
    insert.run('new-name','草稿评论',1)
    insert.run(gallery.slug,'未审核评论',0)
    const mixed=await (await page('/')).text()
    assert.match(mixed,/相册评论[\s\S]*一条留言/)
    assert.doesNotMatch(mixed,/草稿评论|未审核评论|192\.0\.2\.98/)
    assert.ok(mixed.includes('/roco-gallery.html#message-2'))
    assert.ok((await (await page('/roco-gallery.html')).text()).includes('id="message-2"'))
    insert.run('@guestbook','较新留言',1)
    insert.run(gallery.slug,'最新留言',1)
    const latest=await (await page('/')).text()
    assert.match(latest,/最新留言[\s\S]*较新留言[\s\S]*相册评论/)
    assert.doesNotMatch(latest,/一条留言/)
    await api('moderate',{id:6,action:'hide'})
    const hidden=await (await page('/')).text()
    assert.doesNotMatch(hidden,/最新留言/)
    assert.match(hidden,/一条留言/)
    for(let i=0;i<13;i++)insert.run(gallery.slug,'分页评论'+i,1)
    const first=await (await page('/comments')).text()
    const second=await (await page('/comments?page=2')).text()
    assert.match(first,/分页评论12[\s\S]*href="\/comments\?page=2"/)
    assert.doesNotMatch(first,/一条留言/)
    assert.match(second,/guestbook#message-1[\s\S]*一条留言[\s\S]*href="\/comments\?page=1"/)
    assert.doesNotMatch((first+second).replaceAll(origin,''),/草稿评论|未审核评论|最新留言|192\.0\.2\.98|127\.0\.0\.1/)
    assert.equal((await page('/comments?page=3')).status,404)
  }finally{fixture.close()}
  await api('moderate',{id:1,action:'hide'})
  assert.doesNotMatch(await (await page('/')).text(),/一条留言/)
  assert.equal((await api('state')).comments.find(c=>c.id===1).ip,'127.0.0.1')
  const backup=await fetch(origin+'/api/backup',{method:'POST',headers:{origin,cookie,'X-Ringo':'1'}})
  assert.equal(backup.status,200)
  await backup.arrayBuffer()
  const copy=new DatabaseSync(join(dir,'backup-'+(await api('state')).now.slice(0,10)+'.sqlite'),{readOnly:true})
  try{assert.equal(copy.prepare('SELECT ip FROM comments WHERE id=1').get().ip,'127.0.0.1')}
  finally{copy.close()}
  data.settings.guestbook=false
  await api('save',{data,rev})
  assert.equal((await page('/guestbook')).status,404)
  await api('comment',{slug:'@guestbook',author:'路人',body:'不应公开'},403)
})
