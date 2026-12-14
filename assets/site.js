const root = document.documentElement
const toggle = document.querySelector('#theme')
let choice = document.body.dataset.themeDefault
try { if (!toggle.hidden) choice = localStorage.getItem('ringo-theme') || choice } catch {}
root.dataset.theme = choice === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : choice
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
const items = JSON.parse(document.querySelector('#searchData').textContent)
function search() {
  const words = input.value.toLowerCase().trim().split(/\s+/)
  results.replaceChildren()
  for (const item of items) {
    const text = (item.title+' '+item.text).toLowerCase()
    if (!words.every(word => text.includes(word))) continue
    const row = document.createElement('a')
    row.href = item.url
    if (/^https?:/.test(item.url)) {
      row.target = '_blank'
      row.rel = 'noopener noreferrer'
    } else row.addEventListener('click', () => dialog.close())
    const kind = document.createElement('small')
    kind.textContent = item.kind
    row.append(kind, item.title)
    results.append(row)
  }
  if (!results.children.length) results.textContent = '没有找到匹配的内容，换个关键词试试。'
  results.scrollTop = 0
}
function openSearch() {
  input.value = ''
  search()
  dialog.showModal()
  input.focus()
}
document.querySelector('#openSearch').addEventListener('click', openSearch)
input.addEventListener('input', search)
input.addEventListener('keydown', event => {
  if (event.isComposing) return
  if (event.key === 'Enter' || event.key === 'ArrowDown') {
    event.preventDefault()
    const first = results.querySelector('a')
    if (event.key === 'Enter') first?.click()
    else first?.focus()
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
