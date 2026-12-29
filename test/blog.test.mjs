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

test('recent updates merge articles with older notes regardless of the feed limit and pins',()=>{
  const data=structuredClone(initial)
  data.settings.limit=2
  data.settings.updateLimit=3
  data.posts.forEach((p,i)=>{
    p.publishAt='2021-01-0'+(4-i)+'T00:00'
    p.title='article-'+i
    p.pinned=i===2
  })
  data.notes=[{id:'a',body:'old-note',publishAt:'2019-02-01T00:00',repo:'',hidden:false}]
  const updates=()=>render('/',data).split('class="updates">')[1].split('</div>')[0]
  assert.match(updates(),/article-0[\s\S]*article-1[\s\S]*article-2/)
  assert.doesNotMatch(updates(),/old-note/)
  data.notes[0].publishAt='2021-01-03T12:00'
  assert.match(updates(),/article-0[\s\S]*old-note[\s\S]*article-1/)
})

test('a public note leads the homepage even when newer articles fill the timeline',()=>{
  const data=structuredClone(initial)
  data.settings.updateLimit=1
  const first={id:'a',publishAt:'2019-02-01T00:00',body:'<日常>',image:'/assets/music.webp',hidden:false,repo:'fiora'}
  data.notes=[first,{...first,id:'b',body:'不可见',hidden:true,publishAt:'2020-03-01T00:00'}]
  validate(data)
  assert.deepEqual(first.images,['/assets/music.webp'])
  const html=render('/',data)
  assert.match(html,/id="n-a"[\s\S]*&lt;日常&gt;[\s\S]*note-pictures[\s\S]*note-project[\s\S]*class="updates"[\s\S]*id="articles"/)
  assert.doesNotMatch(html,/不可见/)
  data.settings.showUpdates=false
  assert.doesNotMatch(render('/',data),/class="moment"|class="updates"/)
  assert.match(render('/notes',data),/id="n-a"/)
})
test('note galleries validate all images and load only three thumbnails on the homepage',()=>{
  const data=structuredClone(initial)
  const images=Array.from({length:9},(_,i)=>'/media/'+String(i).padStart(36,'0'))
  const n={id:'gallery',publishAt:'2020-02-01T00:00',body:'九张',images,repo:'',hidden:false}
  data.notes=[n]
  validate(data,()=>true)
  for(const [path,count] of [['/',3],['/notes',9]]){
    const html=render(path,data)
    assert.equal(html.match(/variant=thumb/g).length,count)
    assert.equal(html.match(/href="\/media\//g).length,9)
  }
  for(const invalid of [[...images,'/assets/music.webp'],[images[0],images[0]],['/assets/gallery.webp','bad-url'],{}]){
    n.images=invalid
    assert.throws(()=>validate(data,()=>true))
  }
})
test('notes pin independently of timeline order, escape moods and ignore nonpublic pins',()=>{
  const data=structuredClone(initial)
  data.posts=[]
  const n={id:'new',body:'刚刚发布',publishAt:'2022-01-01T18:00',hidden:false,repo:''}
  data.notes=[n,{...n,id:'old',body:'之前发布',publishAt:'2020-01-01T18:00',pinned:true,mood:'<晴天>'},
    {...n,id:'future',body:'保密',pinned:true,publishAt:'2099-01-01T18:00'},{...n,id:'secret',body:'保密',hidden:true,pinned:true}]
  validate(data)
  assert.equal(n.pinned,false)
  assert.equal(n.allowComments,true)
  assert.equal(n.mood,'')
  const home=render('/',data)
  assert.match(home,/id="n-old"[\s\S]*置顶[\s\S]*&lt;晴天&gt;[\s\S]*class="updates"[\s\S]*刚刚发布[\s\S]*之前发布/)
  assert.match(render('/notes',data),/id="n-old"[\s\S]*id="n-new"/)
  assert.doesNotMatch(home+render('/notes',data),/保密|<晴天>/)
  data.notes[1].pinned=false
  assert.match(render('/',data),/id="n-new"/)
  for(const invalid of [{mood:'长'.repeat(21)},{pinned:'true'},{allowComments:0}]){
    assert.throws(()=>validate({...data,notes:[{...n,...invalid}]}))
  }
})
test('only the old low mood preset is upgraded, while custom and empty tags are preserved',()=>{
  const data=structuredClone(initial)
  data.notes=['🥲 低落','🥲 自定义',''].map((mood,i)=>({id:'m'+i,mood,body:'日常',publishAt:'2022-01-01T18:00',hidden:false,repo:''}))
  validate(data)
  assert.deepEqual(data.notes.map(n=>n.mood),['😔 低落','🥲 自定义',''])
  for(const page of ['/','/notes']){
    const html=render(page,data)
    assert.match(html,/class="tag mood">😔 低落/)
    assert.doesNotMatch(html,/🥲 低落|class="tag mood"><\/span>/)
  }
})
test('archive groups by year and month, preserves tags and omits empty dates',()=>{
  const data=structuredClone(initial)
  data.posts[0].tags='阅读，书签'
  data.posts.forEach((p,i)=>p.publishAt=['2024-02-12','2023-11-10','2024-01-15'][i]+'T00:00')
  validate(data)
  const page=render('/archive.html',data)
  assert.match(page,/2024 年[\s\S]*2 月[\s\S]*1 月[\s\S]*2023 年[\s\S]*11 月/)
  assert.equal(page.match(/class="archive-year"/g).length,2)
  assert.match(page,/data-group="书签"/)
  data.posts[1].status='draft'
  assert.doesNotMatch(render('/archive.html',data),/2023 年|11 月/)
})
