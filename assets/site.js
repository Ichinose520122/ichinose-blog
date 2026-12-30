const root = document.documentElement
function dailyVisitor(day){
  // Only share an anonymous key between tabs after a confirmed page view.
  try{
    const key='ringo:daily-visitor'
    const [date,id]=(localStorage.getItem(key)||'').split(':')
    if(date===day&&/^[0-9a-f]{32}$/.test(id))return id
    const bytes=crypto.getRandomValues(new Uint8Array(16))
    const visitor=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
    localStorage.setItem(key,day+':'+visitor)
    return visitor
  }catch{return undefined}
}
function trackView(token){
  const query=new URLSearchParams(location.search)
  const path=location.pathname==='/index.html'?'/':location.pathname
  const key='ringo:view:'+JSON.stringify([path,query.get('category'),query.get('page')])
  const events=new AbortController()
  const options={signal:events.signal,passive:true,capture:true}
  let timer
  const visible=()=>document.visibilityState==='visible'&&!document.prerendering
  function confirmView(event){
    if(!visible()||(event&&!event.isTrusted))return
    if(!event&&!document.hasFocus())return
    events.abort()
    clearTimeout(timer)
    const now=Date.now()
    const day=time=>new Date(time+28800000).toISOString().slice(0,10)
    const today=day(now)
    try{
      const last=Number(sessionStorage.getItem(key))
      if(now-last<30000&&now>=last&&day(last)===today)return
      sessionStorage.setItem(key,String(now))
    }catch{}
    fetch('/api/page-view',{method:'POST',keepalive:true,headers:{'X-Ringo':'1','Content-Type':'application/json'},
      body:JSON.stringify({token,visitor:dailyVisitor(today)})}).catch(()=>{})
  }
  function schedule(){
    clearTimeout(timer)
    if(visible()&&document.hasFocus())timer=setTimeout(confirmView,5000)
  }
  for(const name of ['pointerdown','keydown','wheel','touchstart','click'])addEventListener(name,confirmView,options)
  for(const name of ['pageshow','focus','blur','visibilitychange','prerenderingchange'])addEventListener(name,schedule,options)
  schedule()
}
if(document.body.dataset.view)trackView(document.body.dataset.view)
document.addEventListener('click',event=>{
  if(!event.isTrusted||document.visibilityState!=='visible')return
  const link=event.target.closest('a[data-project]')
  if(link)fetch('/api/project-visit',{method:'POST',keepalive:true,headers:{'X-Ringo':'1','Content-Type':'application/json'},body:JSON.stringify({repo:link.dataset.project})}).catch(()=>{})
})
const toggle = document.querySelector('#theme')
const menu = document.querySelector('#menu')
const navigation = document.querySelector('#navigation')
if (menu) {
  function setMenu(open) {
    navigation.classList.toggle('expanded',open)
    menu.setAttribute('aria-expanded',String(open))
  }
  menu.addEventListener('click',()=>{
    const opening=!navigation.classList.contains('expanded')
    setMenu(opening)
    if(opening)navigation.querySelector('a')?.focus()
  })
  document.addEventListener('click',event=>{if(!menu.contains(event.target))setMenu(false)})
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape' && navigation.classList.contains('expanded')){
      setMenu(false)
      menu.focus()
    }
  })
  document.addEventListener('focusin',event=>{
    if(!navigation.contains(event.target) && event.target!==menu)setMenu(false)
  })
}
function labelTheme() {
  toggle.title = root.dataset.theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'
  toggle.setAttribute('aria-label', toggle.title)
}
labelTheme()
toggle.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
  try { localStorage.setItem('ringo-theme', root.dataset.theme) } catch {}
  labelTheme()
})

const dialog = document.querySelector('dialog')
const input = dialog.querySelector('input')
const results = document.querySelector('#matches')
let searchTimer, controller, queuedKey
function search(delay=150) {
  clearTimeout(searchTimer)
  controller?.abort()
  queuedKey = null
  controller = new AbortController()
  const {signal} = controller
  results.setAttribute('aria-busy','true')
  results.textContent = '正在查找…'
  searchTimer = setTimeout(async()=>{
    try {
      const response=await fetch('/api/search?q='+encodeURIComponent(input.value.trim()),{signal})
      if(!response.ok)throw Error()
      const items=await response.json()
      if(signal.aborted)return
      showResults(items)
      if(queuedKey)selectResult(queuedKey)
    } catch {
      if(!signal.aborted)results.textContent='暂时无法搜索，请稍后再试。'
    } finally {
      if(!signal.aborted)results.removeAttribute('aria-busy')
    }
  },delay)
}
function showResults(items) {
  results.replaceChildren()
  for (const item of items) {
    const row = document.createElement('a')
    row.href = item.url
    if (/^https?:/.test(item.url)) {
      row.target = '_blank'
      row.rel = 'noopener noreferrer'
    } else row.addEventListener('click', () => dialog.close())
    const kind = document.createElement('small')
    kind.textContent = item.kind
    const label = document.createElement('span')
    const excerpt = document.createElement('em')
    excerpt.textContent = item.excerpt
    label.append(item.title,excerpt)
    row.append(kind,label)
    results.append(row)
  }
  if (!results.children.length) results.textContent = '没有找到匹配的内容，换个关键词试试。'
  results.scrollTop = 0
}
results.addEventListener('keydown',event=>{
  if(!event.target.matches('a'))return
  if(event.key==='ArrowDown'){
    event.preventDefault()
    event.target.nextElementSibling?.focus()
  }else if(event.key==='ArrowUp'){
    event.preventDefault()
    ;(event.target.previousElementSibling||input).focus()
  }
})
function openSearch() {
  input.value = ''
  search(0)
  dialog.showModal()
  input.focus()
}
document.querySelector('#openSearch').addEventListener('click', openSearch)
dialog.addEventListener('close',()=>{clearTimeout(searchTimer);controller?.abort()})
input.addEventListener('input',event=>{if(!event.isComposing)search()})
function selectResult(key){
  const first=results.querySelector('a')
  if(key==='Enter')first?.click()
  else first?.focus()
}
input.addEventListener('keydown', event => {
  if (event.isComposing) return
  if (event.key === 'Enter' || event.key === 'ArrowDown') {
    event.preventDefault()
    if(results.hasAttribute('aria-busy'))queuedKey=event.key
    else selectResult(event.key)
  }
})
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close()
})
document.addEventListener('keydown', event => {
  if (!document.querySelector('#openSearch').hidden && !event.target.matches('input, textarea') && !dialog.open && !event.isComposing && event.key === '/' && !event.ctrlKey && !event.altKey && !event.metaKey) {
    event.preventDefault()
    openSearch()
  }
})
// Keep the admin link visible on small screens and move secondary actions into the menu.
const compact=matchMedia('(max-width: 880px)')
const github=document.querySelector('.actions [aria-label="GitHub"]')
function fitHeader(){
  if(!menu)return
  for(const item of [toggle,github].filter(Boolean)){
    if(compact.matches)navigation.append(item)
    else document.querySelector('.guestbook-entry, .admin-entry').before(item)
  }
}
compact.addEventListener('change',fitHeader)
fitHeader()
const filters = document.querySelector('.filters')
if (filters) {
  filters.hidden = false
  const buttons=[...filters.querySelectorAll('button')]
  function chooseGroup(button){
    const group=button.dataset.group
    for (const b of filters.children) b.setAttribute('aria-pressed', String(button === b))
    for (const card of document.querySelectorAll('[data-category]')) {
      card.hidden = !!group && card.dataset.category !== group
    }
    for (const row of document.querySelectorAll('[data-topics]')) {
      row.hidden = !!group && !JSON.parse(row.dataset.topics).includes(group)
    }
    for(const section of document.querySelectorAll('.archive-month,.archive-year')){
      section.hidden=!section.querySelector('.entry:not([hidden])')
    }
  }
  const readGroup=()=>chooseGroup(buttons.find(b=>b.dataset.group===new URL(location.href).searchParams.get('group'))||buttons[0])
  readGroup()
  window.addEventListener('popstate',readGroup)
  filters.addEventListener('click',event=>{
    const button=event.target.closest('button')
    if(!button)return
    const url=new URL(location.href)
    if(button.dataset.group)url.searchParams.set('group',button.dataset.group)
    else url.searchParams.delete('group')
    if(url.href!==location.href)history.pushState(null,'',url)
    chooseGroup(button)
  })
}
for(const form of document.querySelectorAll('.reply:not(.unlock)'))form.addEventListener('submit',async event=>{
  event.preventDefault()
  const f=event.target,output=f.querySelector('output')
  f.querySelector('button').disabled=true
  try{
    const r=await fetch('/api/comment',{method:'POST',headers:{'Content-Type':'application/json','X-Ringo':'1'},body:JSON.stringify({slug:f.dataset.slug,...Object.fromEntries(new FormData(f))})})
    if(!r.ok)throw Error((await r.json()).error)
    f.reset()
    output.textContent=(f.dataset.slug.startsWith('@note:')?'评论':'留言')+'已提交，等待审核。'
  }catch(err){output.textContent=err.message}
  finally{f.querySelector('button').disabled=false}
})

function showThread(button,open){
  button.setAttribute('aria-expanded',String(open))
  document.getElementById(button.getAttribute('aria-controls')).hidden=!open
}
for(const button of document.querySelectorAll('.note-toggle')){
  button.onclick=()=>showThread(button,button.getAttribute('aria-expanded')!=='true')
}
function revealNoteComment(){
  if(!/^#(message-\d+|thread-[a-z0-9-]+)$/.test(location.hash))return
  const target=document.getElementById(location.hash.slice(1))
  const button=target?.closest('.moment')?.querySelector('.note-toggle')
  if(!button)return
  showThread(button,true)
  target.scrollIntoView({block:'center'})
}
addEventListener('hashchange',revealNoteComment)
revealNoteComment()
for(const button of document.querySelectorAll('.note-like')){
  button.onclick=async()=>{
    const output=button.closest('.moment').querySelector('.like-error')
    output.textContent=''
    button.disabled=true
    try{
      const liked=button.getAttribute('aria-pressed')!=='true'
      const response=await fetch('/api/note-like',{method:'POST',headers:{'Content-Type':'application/json','X-Ringo':'1'},
        body:JSON.stringify({id:button.dataset.id,liked})})
      const result=await response.json()
      if(!response.ok){output.textContent=result.error;return}
      button.setAttribute('aria-pressed',String(result.liked))
      button.querySelector('span').textContent=result.liked?'已赞':'点赞'
      button.querySelector('b').textContent=result.total
    }catch{output.textContent='暂时无法更新点赞，请稍后再试。'}
    finally{button.disabled=false}
  }
}

function enableSwipes(el,move){
  let start
  el.addEventListener('touchstart',e=>start=e.touches.length===1?e.touches[0]:null,{passive:true})
  el.addEventListener('touchend',e=>{
    if(!start||e.touches.length)return
    const end=e.changedTouches[0],dx=end.clientX-start.clientX
    if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(end.clientY-start.clientY)*1.5)move(dx<0?1:-1)
    start=null
  },{passive:true})
}
function lightbox(items,index){
  const box=document.createElement('dialog')
  box.className='photo-viewer'
  box.setAttribute('aria-label','图片预览')
  box.innerHTML='<button class="exit" aria-label="关闭预览">×</button><button class="prev" aria-label="上一张">‹</button><img alt=""><button class="next" aria-label="下一张">›</button><div><span></span><a target="_blank" rel="noopener noreferrer">在图库打开 ↗</a></div>'
  const img=box.querySelector('img'),link=box.querySelector('a')
  function move(step){
    index=(index+step+items.length)%items.length
    const photo=items[index]
    img.alt=photo.label||'照片'
    img.onerror=()=>{img.onerror=null;img.src=photo.src}
    img.src=photo.href?photo.src.replace('?variant=thumbnail','?variant=preview'):photo.src
    box.querySelector('span').textContent=(items.length>1?(index+1)+' / '+items.length+'　':'')+(photo.label||'')
    link.hidden=!photo.href
    if(photo.href)link.href=photo.href
  }
  for(const [cls,step] of [['.prev',-1],['.next',1]]){
    const button=box.querySelector(cls)
    button.hidden=items.length<2
    button.onclick=()=>move(step)
  }
  box.onkeydown=e=>{
    if(e.key==='ArrowLeft')move(-1)
    if(e.key==='ArrowRight')move(1)
  }
  enableSwipes(img,move)
  box.onclick=e=>{if(e.target===box||e.target.closest('.exit'))box.close()}
  box.onclose=()=>box.remove()
  document.body.append(box)
  move(0)
  box.showModal()
}
async function startAlbum(album){
  const stage=album.querySelector('.photo-open'),controls=album.querySelector('.slide-buttons')
  const [prev,pause,next]=controls.children
  const link=album.querySelector('.photo-info a'),film=album.querySelector('.filmstrip')
  let pos=-1,busy=false,paused=album.dataset.auto!=='true'||matchMedia('(prefers-reduced-motion: reduce)').matches
  stage.onclick=()=>lightbox([{src:stage.querySelector('img').src,label:'小洛克的冒险'}],0)
  let list
  try{
    const response=await fetch('/api/photos')
    if(!response.ok)return
    list=await response.json()
  }catch{return}
  if(!list.length)return
  if(album.dataset.order==='random')for(let n=list.length-1;n>0;n--){
    const m=Math.floor(Math.random()*(n+1))
    ;[list[n],list[m]]=[list[m],list[n]]
  }
  for(const item of list)if(['未分类','未分组','未命名'].includes(item.label))item.label='小洛克的冒险'
  const updatePause=()=>{pause.textContent=paused?'播放':'暂停';pause.setAttribute('aria-label',pause.textContent+'轮播')}
  updatePause()
  function thumbnails(){
    if(!film||list.length<2)return
    const start=Math.floor(pos/4)*4
    if(film.dataset.start!==String(start)){
      film.dataset.start=start
      film.replaceChildren()
      list.slice(start,start+4).forEach((item,n)=>{
        const button=document.createElement('button'),thumb=new Image()
        thumb.alt=''
        thumb.referrerPolicy='no-referrer'
        thumb.src=item.src
        button.setAttribute('aria-label','查看第 '+(start+n+1)+' 张照片')
        button.onclick=()=>select(start+n)
        button.append(thumb);film.append(button)
      })
      film.hidden=false
    }
    Array.from(film.children).forEach((button,n)=>button.setAttribute('aria-pressed',String(n+start===pos)))
  }
  async function select(to,step=1){
    if(busy)return
    busy=true
    try{
      for(let i=0;i<list.length;i++){
        const index=(to+i*step+list.length*2)%list.length,item=list[index],img=new Image()
        img.referrerPolicy='no-referrer';img.src=item.src;img.alt=item.label
        try{await img.decode()}catch{continue}
        pos=index
        stage.querySelector('img').replaceWith(img)
        stage.onclick=()=>lightbox(list,pos)
        link.href=item.href;link.querySelector('b').textContent=item.label
        album.querySelector('.photo-info small').textContent=String(pos+1).padStart(2,'0')+' / '+list.length
        controls.hidden=list.length<2
        thumbnails()
        return
      }
    }finally{busy=false}
  }
  const move=step=>select(pos+step,step)
  prev.onclick=()=>move(-1)
  next.onclick=()=>move(1)
  pause.onclick=()=>{paused=!paused;updatePause()}
  enableSwipes(stage,move)
  await select(0)
  if(list.length>1&&pos>=0)setInterval(()=>{
    const rect=album.getBoundingClientRect()
    if(!paused&&!document.hidden&&!document.querySelector('dialog[open]')&&rect.bottom>0&&rect.top<innerHeight&&!stage.matches(':focus')&&!link.matches(':focus'))move(1)
  },Number(album.dataset.seconds)*1000)
}
const album=document.querySelector('.album')
if(album)startAlbum(album)
const expand=document.querySelector('.expand-posts')
if(expand){
  expand.hidden=false
  expand.onclick=()=>{document.querySelector('.feed').classList.add('all-posts');expand.hidden=true}
}
const topButton=document.querySelector('.backtop')
if(topButton){
  const update=()=>topButton.hidden=scrollY<innerHeight*.65
  topButton.onclick=()=>scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  addEventListener('scroll',update,{passive:true})
  update()
}
const unlock=document.querySelector('.unlock')
if(unlock)unlock.onsubmit=async ev=>{
  ev.preventDefault()
  const out=unlock.querySelector('output')
  try{
    const r=await fetch('/api/unlock',{method:'POST',headers:{'X-Ringo':'1','Content-Type':'application/json'},body:JSON.stringify({slug:unlock.dataset.slug,password:unlock.querySelector('input').value})})
    if(!r.ok)throw Error((await r.json()).error)
    location.reload()
  }catch(err){out.textContent=err.message}
}
const share=document.querySelector('.copy-post')
if(share){
  share.hidden=false
  share.onclick=async()=>{
    try{await navigator.clipboard.writeText(location.origin+location.pathname);share.textContent='已复制文章链接'}
    catch{share.textContent='请复制浏览器地址栏中的链接'}
  }
  readingTools(document.querySelector('.article-body'))
}

function readingTools(body){
  const bar=document.createElement('progress')
  bar.className='read-progress'
  bar.setAttribute('aria-label','阅读进度')
  document.body.append(bar)
  const headings=[...body.querySelectorAll('h2,h3')]
  const wide=matchMedia('(min-width:1280px)')
  const links=[]
  let active=-1
  if(headings.length){
    const section=document.createElement('div')
    section.className='reading-section'
    const toc=document.createElement('details')
    toc.className='toc'
    const summary=document.createElement('summary')
    summary.textContent='文章目录 · '+headings.length+' 节'
    toc.append(summary)
    headings.forEach((heading,index)=>{
      heading.id='section-'+(index+1)
      const link=document.createElement('a')
      link.href='#'+heading.id
      link.textContent=heading.textContent
      if(heading.tagName==='H3')link.className='subheading'
      link.onclick=()=>{if(!wide.matches)toc.open=false}
      links.push(link)
      toc.append(link)
    })
    body.before(section)
    section.append(toc,body)
    toc.open=wide.matches
    wide.addEventListener('change',()=>{toc.open=wide.matches})
    if(/^#section-\d+$/.test(location.hash))document.querySelector(location.hash)?.scrollIntoView()
  }

  const key='ringo:read:'+location.pathname
  const marker=document.createElement('div')
  marker.className='resume-reading'
  marker.hidden=true
  const resume=document.createElement('button'),dismiss=document.createElement('button')
  dismiss.textContent='忽略'
  marker.append(resume,dismiss)
  body.closest('article').querySelector('h1').after(marker)
  const forget=()=>{try{localStorage.removeItem(key)}catch{}}
  let saved
  try{saved=JSON.parse(localStorage.getItem(key))}catch{}
  if(saved&&Date.now()-saved.time>90*86400000){forget();saved=null}
  if(!location.hash&&saved?.progress>0&&saved.progress<1&&saved.size===body.textContent.length){
    marker.hidden=false
    resume.textContent='继续上次阅读 · '+Math.round(saved.progress*100)+'%'
    resume.onclick=()=>{
      marker.hidden=true
      const anchor=body.children[saved.index]
      const rect=body.getBoundingClientRect()
      const top=anchor?anchor.getBoundingClientRect().top+anchor.offsetHeight*saved.offset:rect.top+rect.height*saved.progress
      scrollBy({top:top-innerHeight*.3,behavior:'instant'})
    }
    dismiss.onclick=()=>{marker.hidden=true;forget()}
  }
  const length=body.textContent.length
  let frame,timeout,scrolled=false
  function remember(){
    if(!scrolled)return
    const rect=body.getBoundingClientRect()
    const line=innerHeight*.3
    if(rect.bottom<=innerHeight+10){forget();return}
    if(rect.top>0||rect.height<innerHeight*1.3)return
    const index=Array.prototype.findIndex.call(body.children,el=>el.getBoundingClientRect().bottom>line)
    const anchor=body.children[index]?.getBoundingClientRect()
    const offset=anchor?.height?Math.max(0,(line-anchor.top)/anchor.height):0
    const progress=(line-rect.top)/rect.height
    try{localStorage.setItem(key,JSON.stringify({index,offset,progress,time:Date.now(),size:length}))}catch{}
  }
  function update(){
    frame=null
    const rect=body.getBoundingClientRect()
    bar.value=Math.max(0,Math.min(1,(innerHeight*.8-rect.top)/Math.max(1,rect.height)))
    const current=headings.findLastIndex(h=>h.getBoundingClientRect().top<=Math.max(100,innerHeight*.22))
    if(active===current)return
    links[active]?.removeAttribute('aria-current')
    active=current
    const link=links[active]
    if(!link)return
    link.setAttribute('aria-current','location')
    const toc=link.parentNode
    if(wide.matches&&toc.open){
      const delta=link.getBoundingClientRect().top-toc.getBoundingClientRect().top
      if(delta<0||delta+link.offsetHeight>toc.clientHeight)toc.scrollTop+=delta-toc.clientHeight/2
    }
  }
  addEventListener('scroll',()=>{
    scrolled=true
    if(!frame)frame=requestAnimationFrame(update)
    clearTimeout(timeout)
    timeout=setTimeout(remember,400)
  },{passive:true})
  addEventListener('resize',update)
  addEventListener('pagehide',remember)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)remember()})
  update()
}
for(const code of document.querySelectorAll('.article-body pre code')){
  const button=document.createElement('button')
  button.textContent='复制代码'
  button.onclick=async()=>{
    try{await navigator.clipboard.writeText(code.textContent);button.textContent='已复制'}
    catch{button.textContent='请手动复制'}
    setTimeout(()=>button.textContent='复制代码',1600)
  }
  code.parentNode.prepend(button)
}
for(const link of document.querySelectorAll('.note-stream .note-link')){
  if(!navigator.clipboard?.writeText)break
  link.textContent='复制链接'
  link.addEventListener('click',async event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return
    event.preventDefault()
    try{
      await navigator.clipboard.writeText(link.href)
      link.textContent='已复制'
      setTimeout(()=>link.textContent='复制链接',1800)
    }catch{location.href=link.href}
  })
}
for(const group of document.querySelectorAll('.note-pictures')){
  const links=[...group.querySelectorAll('a')]
  links.forEach((link,index)=>link.addEventListener('click',event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return
    event.preventDefault()
    lightbox(links.map(a=>({src:a.href,label:'碎碎念配图'})),index)
  }))
}
const photos=[...document.querySelectorAll('.article-body img,article.prose > .wide')].filter(img=>!img.closest('a'))
for(const image of photos){
  const button=document.createElement('button')
  button.className='zoom'
  button.setAttribute('aria-label','放大查看 '+(image.alt||'图片'))
  image.replaceWith(button)
  button.append(image)
  button.onclick=()=>lightbox(photos.map(img=>({src:img.src,label:img.alt})),photos.indexOf(image))
}
