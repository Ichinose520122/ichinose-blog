const root = document.documentElement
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
document.querySelector('.reply')?.addEventListener('submit',async event=>{
  event.preventDefault()
  const f=event.target,output=f.querySelector('output')
  f.querySelector('button').disabled=true
  try{
    const r=await fetch('/api/comment',{method:'POST',headers:{'Content-Type':'application/json','X-Ringo':'1'},body:JSON.stringify({slug:f.dataset.slug,...Object.fromEntries(new FormData(f))})})
    if(!r.ok)throw Error((await r.json()).error)
    f.reset()
    output.textContent='留言已提交，等待审核。'
  }catch(err){output.textContent=err.message}
  finally{f.querySelector('button').disabled=false}
})

async function startAlbum(album){
  let list=[]
  try{
    const response=await fetch('/api/photos')
    if(response.ok)list=await response.json()
  }catch{ /* Keep the local illustration. */ }
  if(!list.length)return
  for(let i=list.length-1;i>0;i--){
    const random=Math.floor(Math.random()*(i+1))
    ;[list[i],list[random]]=[list[random],list[i]]
  }
  const controls=album.querySelector('.slide-buttons')
  const [prev,pause,next]=controls.children
  const link=album.querySelector('a')
  let pos=-1, busy=false, paused=matchMedia('(prefers-reduced-motion: reduce)').matches
  const label=()=>pause.textContent=paused?'播放':'暂停'
  label()
  async function move(step){
    if(busy||!list.length)return
    busy=true
    try{
      for(let tries=0;tries<list.length;tries++){
        pos=(pos+step+list.length)%list.length
        const item=list[pos],img=new Image()
        img.referrerPolicy='no-referrer'
        img.src=item.src
        try{await img.decode()}catch{continue}
        link.querySelector('img').replaceWith(img)
        link.href=item.href
        const caption=['未分类','未分组','未命名'].includes(item.label)?'小洛克的冒险':item.label
        link.querySelector('span').firstChild.textContent=caption+' '
        controls.hidden=list.length<2
        return
      }
    }finally{busy=false}
  }
  prev.onclick=()=>move(-1)
  next.onclick=()=>move(1)
  pause.onclick=()=>{paused=!paused;label()}
  const tick=()=>{
    const rect=album.getBoundingClientRect()
    if(!paused&&!document.hidden&&rect.bottom>0&&rect.top<innerHeight&&!link.matches(':focus'))move(1)
  }
  await move(1)
  if(list.length>1&&!controls.hidden)setInterval(tick,Number(album.dataset.seconds)*1000)
}
const album=document.querySelector('.album')
if(album)startAlbum(album)

const articleBody=document.querySelector('.article-body')
if(articleBody&&articleBody.textContent.length>1200){
  const headings=[...articleBody.querySelectorAll('h2,h3')]
  if(headings.length>=3){
    const toc=document.createElement('details')
    toc.className='toc'
    const title=document.createElement('summary')
    title.textContent='文章目录 · '+headings.length+' 节'
    toc.append(title)
    headings.forEach((h,index)=>{
      h.id='section-'+(index+1)
      const a=document.createElement('a')
      a.href='#'+h.id
      a.textContent=h.textContent
      if(h.tagName==='H3')a.className='subheading'
      toc.append(a)
    })
    articleBody.before(toc)
    if(/^#section-\d+$/.test(location.hash))document.querySelector(location.hash)?.scrollIntoView()
  }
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
for(const image of document.querySelectorAll('.article-body img,article.prose > .wide,.moment img')){
  if(image.closest('a'))continue
  const button=document.createElement('button')
  button.className='zoom'
  button.setAttribute('aria-label','放大查看 '+(image.alt||'图片'))
  image.replaceWith(button)
  button.append(image)
  button.onclick=()=>{
    const viewer=document.createElement('dialog')
    viewer.className='viewer'
    viewer.setAttribute('aria-label','放大图片，点击关闭')
    viewer.append(image.cloneNode())
    viewer.onclick=()=>viewer.close()
    viewer.onclose=()=>viewer.remove()
    document.body.append(viewer)
    viewer.showModal()
  }
}
