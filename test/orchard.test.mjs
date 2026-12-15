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
  await api('moderate',{action:'approve',id:1})
  const board=await (await page('/guestbook')).text()
  assert.match(board,/欢迎回来/)
  assert.doesNotMatch(board.replaceAll(origin+'/assets/','/assets/'),/127\.0\.0\.1|192\.0\.2\.42/)
  await api('moderate',{id:1,action:'hide'})
  assert.equal((await api('state')).comments[0].ip,'127.0.0.1')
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
