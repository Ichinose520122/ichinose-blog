import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, validate, markdown } from '../model.mjs'
import { render, searchSite } from '../render.mjs'

test('initial public blog and pages render',()=>{
  validate(structuredClone(initial))
  for(const url of ['/','/about.html','/archive.html','/projects.html',...initial.posts.map(p=>'/'+p.slug+'.html')]){
    const html=render(url,initial)
    assert.ok(html.includes('林檎手记'))
    assert.match(html, /class="admin-entry" href="\/admin\/" aria-label="管理后台"/)
  }
})
test('custom project website is primary, with source retained as fallback and separate link',()=>{
  const data=structuredClone(initial)
  const project=data.projects[0]
  project.url='https://chat.example.com/start?x=1&y=2'
  validate(data)
  for(const url of ['/','/projects.html','/'+data.posts[0].slug+'.html']){
    assert.ok(render(url,data).includes('class="project" href="https://chat.example.com/start?x=1&amp;y=2"'))
  }
  const destination=()=>searchSite(data,project.name).find(x=>x.kind==='项目'&&x.title===project.name).url
  assert.equal(destination(),project.url)
  assert.ok(render('/projects.html',data).includes('href="'+project.source+'"'))
  project.url=''
  assert.equal(destination(),project.source)
  assert.ok(render('/',data).includes('class="project" href="'+project.source+'"'))
})
test('unpublished content stays out of the site and search data',()=>{
  const data=structuredClone(initial)
  for(const status of ['draft','trash','scheduled']){
    Object.assign(data.posts[0],{title:'unpublished marker',status,publishAt:'2099-01-01T00:00'})
    assert.equal(render('/'+data.posts[0].slug+'.html',data),null)
    assert.deepEqual(searchSite(data,'unpublished marker'),[])
    for(const url of ['/','/archive.html','/projects.html'])assert.ok(!render(url,data).includes('unpublished marker'))
  }
})
test('Markdown escapes raw markup and renders formatted text',()=>{
  assert.equal(markdown('<script>example</script>').includes('<script>'),false)
  assert.ok(markdown('**text**').includes('<strong>text</strong>'))
})

test('home filters before pagination, respects pins and remembers the chosen category',()=>{
  const data=structuredClone(initial)
  const [a,b,c]=data.posts
  data.settings.limit=1
  a.category=c.category='笔记 & 书架'
  b.publishAt='2026-12-31T00:00'
  c.pinned=true
  const query=new URLSearchParams({category:a.category})
  const first=render('/',data,null,query)
  assert.ok(first.includes(c.title)&&!first.includes(a.title)&&!first.includes(b.title))
  assert.ok(first.includes('rel="next"')&&first.includes('category='+encodeURIComponent(a.category).replaceAll('%20','+')+'&amp;page=2#articles'))
  query.set('page','20000')
  const last=render('/',data,null,query)
  assert.ok(last.includes(a.title)&&!last.includes(c.title)&&last.includes('rel="prev"'))
  assert.ok(!last.includes('rel="next"'))
})

test('large article bodies do not travel with the homepage, search still finds them',()=>{
  const data=structuredClone(initial)
  const p=data.posts[0]
  p.body='正文'.repeat(50000)+'文末查找关键字'
  const html=render('/',data)
  assert.ok(!html.includes('文末查找关键字')&&html.length<30000)
  const results=searchSite(data,p.category+' 文末查找关键字')
  assert.equal(results.length,1)
  assert.ok(results[0].excerpt.includes('文末查找关键字'))
  assert.ok(JSON.stringify(results).length<500)
  data.projects[0].hidden=true
  assert.equal(searchSite(data,'').some(item=>item.kind==='项目'&&item.title===data.projects[0].name),false)
  data.settings.showSearch=false
  assert.deepEqual(searchSite(data,''),[])
})

test('old settings load with defaults and sections can be disabled independently',()=>{
  const data=structuredClone(initial)
  const s=data.settings
  delete s.showCategories
  delete s.showShortcuts
  validate(data)
  assert.equal(s.showCategories,true)
  assert.equal(s.showShortcuts,true)
  s.showCategories=s.showShortcuts=s.showProjects=false
  const html=render('/',data)
  for(const cls of ['class="categories"','class="shortcuts"','<aside>'])assert.ok(!html.includes(cls))
  s.showHero=false
  data.posts=[]
  assert.ok(render('/',data).includes('暂时还没有文章'))
})
