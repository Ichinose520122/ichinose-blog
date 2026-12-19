import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {createServer} from 'node:net'
import {DatabaseSync} from 'node:sqlite'
import sharp from 'sharp'
import {initial,validate} from '../model.mjs'
import {render} from '../render.mjs'
import {derivatives} from '../media.mjs'

const fixture=()=>sharp({create:{width:2600,height:1300,channels:3,background:'#206eb8'}})
  .withExif({IFD0:{Artist:'Private Author'},IFD3:{GPSLatitudeRef:'N',GPSLatitude:'12/1 23/1 45/1'}})
  .jpeg().toBuffer()

test('reading image and thumbnail remove GPS, author and other EXIF metadata and bound both dimensions',async()=>{
  const source=await fixture()
  assert.ok((await sharp(source).metadata()).exif.includes('Private Author'))
  const files=await derivatives(source)
  for(const [buf,max] of [[files.reading,2048],[files.thumb,480]]){
    const meta=await sharp(buf).metadata()
    assert.equal(meta.format,'webp')
    assert.equal(meta.width,max)
    assert.equal(meta.height,max/2)
    assert.equal(meta.exif,undefined)
    assert.equal(meta.xmp,undefined)
    assert.equal(meta.icc,undefined)
  }
  await assert.rejects(derivatives(Buffer.from('GIF89a failed')),err=>err.status===400)
})
test('optional homepage details, album settings, series and mobile layout',()=>{
  const d=structuredClone(initial)
  assert.doesNotMatch(render('/',d),/class="now-panel/)
  Object.assign(d.settings,{nowPlaying:'城堡 <桥>',nowBuilding:'个人相册',photoThumbs:false,photoAutoplay:false,photoOrder:'latest',mobileLimit:1,mobileFeed:'reading'})
  d.posts[0].series=d.posts[1].series='一起 <玩>'
  validate(d)
  const home=render('/',d)
  assert.match(home,/城堡 &lt;桥&gt;/)
  assert.match(home,/data-order="latest" data-auto="false"/)
  assert.match(home,/data-mobile="reading"/)
  assert.match(home,/再看 2 篇/)
  assert.doesNotMatch(home,/class="filmstrip"/)
  assert.match(render('/about.html',d),/个人相册/)
  assert.match(render('/'+d.posts[0].slug+'.html',d),/系列 · 一起 &lt;玩&gt;/)
  d.settings.showNow=false
  assert.doesNotMatch(render('/',d)+render('/about.html',d),/个人相册/)
  d.settings.photoOrder='bad'
  assert.throws(()=>validate(d))
})

async function session(t){
  const dir=mkdtempSync(join(tmpdir(),'ringo-media-'))
  const probe=createServer().listen(0,'127.0.0.1')
  await once(probe,'listening')
  const port=probe.address().port
  await new Promise(resolve=>probe.close(resolve))
  const origin='http://127.0.0.1:'+port
  const pass=randomUUID()
  const server=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),
    env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,SITE_ORIGIN:'',ADMIN_PASSWORD:pass},
    stdio:['ignore','pipe','inherit'],windowsHide:true})
  const exit=once(server,'exit')
  t.after(async()=>{
    server.kill()
    await exit
    rmSync(dir,{recursive:true,force:true,maxRetries:3})
  })
  await Promise.race([once(server.stdout,'data'),exit.then(()=>{throw Error('Server stopped')})])
  const get=(path,cookie='')=>fetch(origin+path,{headers:{cookie}})
  async function send(route,data,cookie=''){
    return fetch(origin+'/api/'+route,{method:'POST',headers:{cookie,origin,'X-Ringo':'1'},body:Buffer.isBuffer(data)?data:JSON.stringify(data)})
  }
  const login=await send('login',{password:pass})
  assert.ok(login.ok)
  const owner=login.headers.get('set-cookie').split(';')[0]
  async function api(route,payload,status=200){
    const r=payload?await send(route,payload,owner):await get('/api/'+route,owner)
    const result=await r.json()
    assert.equal(r.status,status,result.error)
    return result
  }
  return {get,send,api,owner,file:join(dir,'blog.sqlite')}
}

test('private uploads, draft previews, published references, unpublishing and password grants',async t=>{
  const {get,send,api,owner}=await session(t)
  const original=await fixture()
  const image=await api('upload?name=photo.jpg&keep=1',original)
  const path='/media/'+image.id,download=path+'?variant=original'
  assert.equal((await get(path)).status,404)
  assert.equal((await get(path+'?variant=thumb')).status,404)
  assert.equal((await get(path,owner)).status,200)
  assert.deepEqual(Buffer.from(await (await get(download,owner)).arrayBuffer()),original)
  const {data,rev}=await api('state')
  const post=data.posts[0]
  Object.assign(post,{status:'draft',title:'私密小记',body:'![照片]('+path+')'})
  let saved=await api('save',{data,rev})
  assert.equal((await get(path)).status,404)
  assert.match(saved.media[0].refs.join(' '),/草稿 · 私密小记/)
  const preview=await api('page-preview',{id:post.slug,article:post})
  assert.ok(preview.html.includes(path))
  assert.equal((await get(path)).status,404)
  post.status='published'
  saved=await api('save',{data,rev:saved.rev})
  assert.ok(saved.media[0].public)
  for(const suffix of ['','?variant=thumb']){
    const response=await get(path+suffix)
    assert.equal(response.status,200)
    assert.match(response.headers.get('cache-control'),/no-store/)
    assert.equal((await sharp(Buffer.from(await response.arrayBuffer())).metadata()).exif,undefined)
  }
  assert.equal((await get(download)).status,404)
  post.status='scheduled';post.publishAt='2099-01-01T00:00'
  saved=await api('save',{data,rev:saved.rev})
  assert.equal((await get(path)).status,404)
  post.status='published';post.locked=true
  await api('save',{data,rev:saved.rev},400)
  const access={slug:post.slug,pass:randomUUID()}
  saved=await api('save',{data,rev:saved.rev,access})
  assert.ok(!JSON.stringify(saved).includes(access.pass))
  assert.equal((await get(path)).status,404)
  const link='/'+post.slug+'.html'
  for(const url of ['/','/archive.html','/projects.html','/comments','/api/search?q='+encodeURIComponent(post.title),link]){
    const html=await (await get(url)).text()
    assert.ok(!html.includes(post.title)&&!html.includes(image.id))
  }
  assert.equal((await send('unlock',{slug:post.slug,password:'wrong'})).status,403)
  const unlock=await send('unlock',{slug:post.slug,password:access.pass})
  const cookie=unlock.headers.get('set-cookie').split(';')[0]
  assert.ok((await (await get(link,cookie)).text()).includes(post.title))
  assert.equal((await get(path,cookie)).status,200)
  assert.equal((await get(download,cookie)).status,404)
  await api('save',{data,rev:saved.rev,access:{slug:post.slug,pass:randomUUID()}})
  assert.equal((await get(path,cookie)).status,404)
})

test('cleanup requires preview and rechecks all references, even ones created after confirmation opened',async t=>{
  const {api,get,owner,file}=await session(t)
  const source=await fixture()
  const a=await api('upload',source),b=await api('upload',source)
  assert.equal(a.originalSize,0)
  assert.equal((await get('/media/'+a.id+'?variant=original',owner)).status,404)
  await api('remove-image',{id:a.id},409)
  const plan=await api('cleanup-preview',{})
  assert.equal(plan.rows.length,2)
  const {data,rev}=await api('state')
  const post={...data.posts[0],body:'![](/media/'+b.id+')'}
  const {version}=await api('buffer',{id:post.slug,post,rev})
  await api('remove-image',{ids:[a.id,b.id],token:plan.token},409)
  assert.equal((await api('state')).media.length,2)
  assert.equal((await api('cleanup-preview',{})).rows.length,1)
  await api('checkpoint',{id:post.slug,post})
  await api('buffer',{id:post.slug,version})
  const next=await api('cleanup-preview',{})
  assert.deepEqual(next.rows.map(m=>m.id),[a.id])
  await api('remove-image',{token:next.token,ids:[a.id]})
  const rows=(await api('state')).media
  assert.equal(rows.length,1)
  assert.ok(rows[0].refs[0].startsWith('历史版本'))
  const db=new DatabaseSync(file)
  try{
    assert.equal(db.prepare('SELECT count(*) AS n FROM image_files').get().n,1)
    const legacy=randomUUID()
    db.prepare("INSERT INTO media VALUES(?, 'old.jpg', 'image/jpeg', ?)").run(legacy,source)
    const path='/media/'+legacy
    assert.equal((await get(path)).status,404)
    const img=await get(path,owner)
    assert.equal(img.headers.get('content-type'),'image/webp')
    assert.deepEqual(Buffer.from(await (await get(path+'?variant=original',owner)).arrayBuffer()),source)
  }finally{db.close()}
})
test('hidden notes, legacy cover references, settings and shared assets handle privacy separately',async t=>{
  const {api,get}=await session(t)
  const {id}=await api('upload',await fixture())
  const path='/media/'+id
  const {data,rev}=await api('state')
  data.notes=[{id:'note',body:'记录',image:path,hidden:true,publishAt:'2020-01-01T00:00',repo:''}]
  data.posts[0].cover=path
  data.posts[0].status='trash'
  let result=await api('save',{data,rev})
  assert.equal((await get(path)).status,404)
  assert.equal(result.media[0].refs.length,2)
  data.settings.banner=path
  result=await api('save',{data,rev:result.rev})
  assert.equal((await get(path)).status,200)
  data.settings.banner=initial.settings.banner
  data.notes[0].hidden=false
  result=await api('save',{data,rev:result.rev})
  assert.equal((await get(path)).status,200)
  data.settings.showNotes=false
  await api('save',{data,rev:result.rev})
  assert.equal((await get(path)).status,404)
})

test('public counts exclude logged-in editors and honor the statistics switch',async t=>{
  const {api,send,get,owner}=await session(t)
  const {data,rev}=await api('state')
  const repo=data.projects[0].repo,slug=data.posts[0].slug
  await get('/'+slug+'.html',owner)
  await get('/'+slug+'.html')
  await send('project-visit',{repo},owner)
  await send('project-visit',{repo})
  data.settings.stats=false
  await api('save',{data,rev})
  await get('/'+slug+'.html')
  await send('project-visit',{repo})
  const {stats}=await api('state')
  assert.equal(stats.views,1)
  assert.deepEqual(stats.articles,[{slug,n:1}])
  assert.deepEqual(stats.projects,[{repo,n:1}])
})
