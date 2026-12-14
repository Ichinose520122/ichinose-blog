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
const filters = document.querySelector('.filters')
if (filters) {
  filters.hidden = false
  filters.addEventListener('click', event => {
    const button = event.target.closest('button')
    if (!button) return
    const group = button.dataset.group
    for (const b of filters.children) b.setAttribute('aria-pressed', String(button === b))
    for (const card of document.querySelectorAll('[data-category]')) {
      card.hidden = !!group && card.dataset.category !== group
    }
    for (const row of document.querySelectorAll('[data-topics]')) {
      row.hidden = !!group && !JSON.parse(row.dataset.topics).includes(group)
    }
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
