import {listed} from './publication.mjs'
import { icon } from './icons.mjs'
import { esc as e, markdown, live, visibleNote, noteDiscussion } from './model.mjs'

const byDate=(a,b)=>b.publishAt.localeCompare(a.publishAt)
const thumb=url=>e(url.startsWith('/media/')?url+'?variant=thumb':url)
const focus=p=>'object-position:'+(p.focusX??50)+'% '+(p.focusY??50)+'%'

const publicNotes=data=>(data.notes||[]).filter(n=>visibleNote(data.settings,n)).sort(byDate)
function messages(slug,items){
  const label=slug.startsWith('@note:')?'评论':'留言'
  return `<form class="reply" data-slug="${e(slug)}">
    <input name="author" aria-label="昵称" placeholder="昵称" maxlength="40" required>
    <textarea name="body" aria-label="${label}内容" maxlength="1000" required placeholder="写下${label}，审核后公开"></textarea>
    <input type="text" name="website" class="leave-empty" aria-hidden="true" tabindex="-1" autocomplete="off">
    <small>为防止刷屏，提交时会随${label}保存来源 IP，仅供站长管理，不会公开。</small>
    <button>提交${label}</button><output role="status"></output></form>
    ${items.map(c=>`<section class="message" id="message-${c.id}"><strong>${e(c.author)}</strong><time>${e(c.created.replace('T',' '))}</time>
      <p>${e(c.body)}</p>${c.reply?`<div class="owner"><strong>站长回复</strong><time>${e(c.replied.replace('T',' '))}</time><p>${e(c.reply)}</p></div>`:''}</section>`).join('')}`
}
const graphemes=new Intl.Segmenter('zh-CN',{granularity:'grapheme'})
function commentAvatar(author){
  const initial=graphemes.segment(author.trim()).containing(0)?.segment||'客'
  let hue=0
  for(const char of author)hue=(hue*31+char.codePointAt(0))%360
  return `<span class="comment-avatar" style="--hue:${hue}" aria-hidden="true">${e(initial)}</span>`
}
function commentListing(s,posts,notes,getComments,page=0){
  if(!s.showRecentComments)return ''
  const sources=new Map()
  const include=kind=>s.recentCommentSource==='all'||s.recentCommentSource===kind
  if(s.guestbook&&include('guestbook'))sources.set('@guestbook',{url:'/guestbook',title:'独立留言板'})
  if(s.comments&&include('posts'))for(const post of posts){
    if(post.allowComments)sources.set(post.slug,{url:'/'+post.slug+'.html',title:post.title})
  }
  if(include('notes'))for(const n of notes){
    if(noteDiscussion(s,n))sources.set('@note:'+n.id,{url:'/notes',title:'碎碎念 · '+n.body.slice(0,24)})
  }
  if(!sources.size)return ''
  const pageSize=15
  const items=getComments?.([...sources.keys()],page?pageSize+1:s.recentCommentLimit,page?(page-1)*pageSize:0)??[]
  if(!items.length)return ''
  const cards=`<div class="recent-messages">${items.slice(0,pageSize).map(c=>{
    const source=sources.get(c.slug)
    return `<a href="${source.url}#message-${c.id}">
      <div class="comment-author">${s.showCommentAvatar?commentAvatar(c.author):''}
        <strong><bdi>${e(c.author)}</bdi></strong>
        ${s.showDate?`<time datetime="${e(c.created)}+08:00">${e(c.created.replace('T',' '))}</time>`:''}
      </div>
      <p>${e(c.body)}</p>
      ${s.showCommentReply&&c.reply?`<div class="recent-reply"><strong>站长</strong><p>${e(c.reply)}</p></div>`:''}
      ${s.showCommentSource?`<small>来自 ${e(source.title)} ${icon('arrow')}</small>`:''}
    </a>`
  }).join('')}</div>`
  if(page){
    const pager=page>1||items.length>pageSize?`<nav class="pager" aria-label="留言分页">
      ${page>1?`<a rel="prev" href="/comments?page=${page-1}">上一页</a>`:'<span></span>'}
      <span>第 ${page} 页</span>
      ${items.length>pageSize?`<a rel="next" href="/comments?page=${page+1}">下一页</a>`:'<span></span>'}
    </nav>`:''
    return cards+pager
  }
  return `<section class="side-section guestbook-card" aria-label="最近留言">
    <div class="heading"><h2>${icon('chat')}最近留言</h2><a class="more" href="/comments">全部留言 ${icon('arrow')}</a></div>
    ${cards}</section>`
}
function moment(s,n,project,projectAttrs,preview,likes,comments){
  const url='/notes#n-'+n.id
  const images=n.images||[]
  const pictures=images.length?`<div class="note-pictures" data-count="${images.length}">
    ${images.map((src,i)=>`<a href="${e(src)}" aria-label="查看第 ${i+1} 张配图"${preview&&i>=3?' hidden':''}>
      ${preview&&i>=3?'':`<img src="${!preview&&images.length===1?e(src):thumb(src)}" alt="碎碎念配图 ${i+1}" loading="lazy" decoding="async">`}
      ${preview&&i===2&&images.length>3?`<span>+${images.length-3}</span>`:''}</a>`).join('')}</div>`:''
  return `<article class="moment" id="n-${n.id}">
    <div class="note-author"><img src="${e(s.logo)}" alt="" width="40" height="40">
      <div><div class="note-byline"><strong>${e(s.name)}</strong>
        ${n.pinned?`<span class="tag pinned">${icon('pin')}置顶</span>`:''}
        ${n.mood?`<span class="tag mood">${e(n.mood)}</span>`:''}</div>
        ${s.showDate?`<time datetime="${n.publishAt}+08:00">${n.publishAt.replace('T',' ')}</time>`:''}</div>
      <a class="note-link" href="${url}">${preview?'查看原帖':'永久链接'} ${icon('arrow')}</a></div>
    <p>${e(n.body)}</p>${pictures}
    <div class="note-actions">
      ${project?`<a class="note-project tag mint" href="${e(project.url||project.source)}" ${projectAttrs(project)}>${icon(project.icon)}${e(project.name)} ${icon('out')}</a>`:''}
      <button class="note-like" data-id="${n.id}" aria-pressed="${Boolean(likes?.liked)}" title="送一颗小苹果，再点取消">
        <img src="/assets/apple.svg" alt="" width="20" height="20"><span>${likes?.liked?'已赞':'点赞'}</span><b>${likes?.total||0}</b></button>
      ${comments?`<button class="note-toggle" aria-controls="thread-${n.id}" aria-expanded="false">${icon('chat')} 评论 ${comments.length}</button>`:''}
    </div>
    <output class="like-error" role="status"></output>
    ${comments?`<div class="note-thread" id="thread-${n.id}" hidden>
      ${messages('@note:'+n.id,preview?comments.slice(0,3):comments)}
      ${preview&&comments.length>3?`<a class="more" href="/notes#thread-${n.id}">查看全部 ${comments.length} 条评论 ${icon('arrow')}</a>`:''}
    </div>`:''}
  </article>`
}
function activity(s,notes,posts,renderNote){
  if(!s.showUpdates)return ''
  const rows=[
    ...notes.map(n=>({publishAt:n.publishAt,url:'/notes#n-'+n.id,text:n.body,kind:'碎碎念'})),
    ...posts.map(p=>({publishAt:p.publishAt,url:'/'+p.slug+'.html',text:p.title,kind:'文章'}))
  ].sort(byDate).slice(0,s.updateLimit)
  if(!rows.length)return ''
  const latest=notes[0]
  return `<div class="wrap highlights" id="updates">
    ${latest?`<section><div class="heading"><h2>${icon('chat')}碎碎念</h2>
      <a class="more" href="/notes">全部碎碎念 ${icon('arrow')}</a></div>${renderNote(latest,true)}</section>`:''}
    <section><div class="heading"><h2>${icon('clock')}最近动态</h2></div>
      <div class="updates">${rows.map(item=>`<a href="${item.url}">
        <small><b class="tag${item.kind==='碎碎念'?' mint':''}">${item.kind}</b>${s.showDate?`<time datetime="${item.publishAt}+08:00">${item.publishAt.slice(5,10).replace('-','/')}</time>`:''}</small>
        <span>${e(item.text.slice(0,110))}</span></a>`).join('')}</div></section>
    </div>`
}
function nowPanel(s,full=false){
  const items=[['nowPlaying','game','在玩'],['nowListening','music','在听'],['nowBuilding','code','在做'],['nowWatching','play','在看'],['nowNext','sprout','计划']]
    .filter(([key])=>s[key]?.trim())
  if(!s.showNow||!items.length)return ''
  return `<section class="now-panel ${full?'now-full':'wrap'}" aria-label="林檎的近况">
    <div class="now-title"><b><i></i>最近在做什么</b>${s.nowUpdated?`<small>更新于 ${e(s.nowUpdated.slice(5).replace('-','/'))}</small>`:''}</div>
    <div class="now-items">${items.map(([key,ico,label])=>`<div>${icon(ico)}<span><small>${label}</small><b>${e(s[key])}</b></span></div>`).join('')}</div>
    ${full?'':`<a href="/about.html#now" aria-label="查看全部近况" title="查看全部近况">${icon('arrow')}</a>`}</section>`
}
function slideshow(s){
  return `<section class="side-section album" data-seconds="${s.photoInterval}" data-order="${s.photoOrder}" data-auto="${s.photoAutoplay}">
    <div class="heading"><h2>${icon('photo')}冒险相册</h2>
      <a class="more" href="https://roco.nekopara.cc/" target="_blank" rel="noopener noreferrer">全部照片 ${icon('out')}</a></div>
    <div class="photo-card">
      <div class="photo-stage"><button class="photo-open" aria-label="放大查看照片"><img src="/assets/gallery.webp" alt="小洛克的冒险" loading="lazy">${icon('expand')}</button>
        <div class="slide-buttons" hidden><button aria-label="上一张">‹</button><button class="pause">暂停</button><button aria-label="下一张">›</button></div>
      </div>
      ${s.photoThumbs?'<div class="filmstrip" hidden></div>':''}
      <div class="photo-info"><a href="https://roco.nekopara.cc/" target="_blank" rel="noopener noreferrer"><b>小洛克的冒险</b> ${icon('out')}</a><small></small></div>
    </div></section>`
}
export function searchSite(data,query){
  if(!data.settings.showSearch)return []
  const terms=query.slice(0,120).trim().toLowerCase().split(/\s+/).filter(Boolean)
  const hits=[]
  function match(title,kind,url,summary,keywords,body=''){
    const heading=title.toLowerCase()
    const fields=(title+' '+summary+' '+keywords).toLowerCase()
    let full
    if(!terms.every(t=>fields.includes(t)||(full??=body.toLowerCase()).includes(t)))return
    const rank=terms.every(t=>heading.includes(t))?0:terms.every(t=>fields.includes(t))?1:2
    const start=rank===2?Math.max(0,full.indexOf(terms.find(t=>!fields.includes(t)))-24):0
    const excerpt=(rank===2?body:summary).slice(start,start+90).replace(/\s+/g,' ')
    hits.push({title,kind,url,excerpt,rank})
  }
  for(const p of data.posts.filter(live).sort(byDate))
    match(p.title,'文章','/'+p.slug+'.html',p.intro,[p.category,p.tags,p.repo].join(' '),p.body)
  for(const p of data.projects)if(!p.hidden)
    match(p.name,'项目',p.url||p.source,p.summary,[p.repo,p.group,p.description].join(' '))
  for(const n of publicNotes(data))match(n.body.slice(0,32),'碎碎念','/notes#n-'+n.id,n.body,'碎碎念')
  return hits.sort((a,b)=>a.rank-b.rank).slice(0,30)
}

function timeline(posts){
  const years=new Map()
  for(const post of posts){
    const [year,month]=post.date.split('-')
    if(!years.has(year))years.set(year,new Map())
    const months=years.get(year)
    if(!months.has(month))months.set(month,[])
    months.get(month).push(post)
  }
  return [...years].map(([year,months])=>`<section class="archive-year">
    <h2>${year} 年</h2>
    ${[...months].map(([month,items])=>`<section class="archive-month">
      <h3>${Number(month)} 月</h3>
      ${items.map(p=>`<a class="entry" data-topics="${e(JSON.stringify([p.category,...p.tags.split(/[,，]/).map(t=>t.trim())]))}" href="/${p.slug}.html"><time datetime="${p.date}">${p.date.slice(5).replace('-',' · ')}</time><strong>${e(p.title)}</strong>${icon('arrow')}</a>`).join('')}
    </section>`).join('')}
  </section>`).join('')||'暂无文章'
}

function homeURL(category,page=1){
  const params=new URLSearchParams()
  if(category)params.set('category',category)
  if(page>1)params.set('page',page)
  return '/'+(params.size?'?'+e(params.toString()):'')+'#articles'
}

function homeFeed(posts,s,params,meta){
  const categories=[...new Set(posts.map(p=>p.category))]
  const selected=params.get('category')
  const category=s.showCategories!==false&&categories.includes(selected)?selected:''
  const filtered=posts.filter(p=>!category||p.category===category)
    .sort((a,b)=>Number(b.pinned)-Number(a.pinned))
  const pages=Math.max(1,Math.ceil(filtered.length/s.limit))
  const page=Math.min(pages,Math.max(1,Math.trunc(Number(params.get('page')))||1))
  const visible=filtered.slice((page-1)*s.limit,page*s.limit)
  const tabs=categories.length>1 && s.showCategories!==false
    ? `<nav class="categories" aria-label="文章分类">${['',...categories].map(item=>
        `<a href="${homeURL(item)}" ${category===item?'aria-current="true"':''}>${e(item||'全部')}</a>`).join('')}</nav>`:''
  const cards=visible.map((p,index)=>`<article${!selected&&page===1&&index>=s.mobileLimit?' class="extra-post"':''}><a class="post" href="/${p.slug}.html">
    ${p.cover?`<div class="cover"><img src="${thumb(p.cover)}" style="${focus(p)}" alt="" decoding="async" ${index>0?'loading="lazy"':''}></div>`:''}
    <div class="summary">${meta(p)}<h3>${e(p.title)}</h3>${p.intro?`<p>${e(p.intro)}</p>`:''}</div>
  </a></article>`).join('')
  const pager=pages>1?`<div class="pager">
    ${page>1?`<a rel="prev" href="${homeURL(category,page-1)}">${icon('arrow')}上一页</a>`:'<span></span>'}
    <span>${page} / ${pages}</span>
    ${page<pages?`<a rel="next" href="${homeURL(category,page+1)}">下一页${icon('arrow')}</a>`:'<span></span>'}
  </div>`:''
  return `<section class="feed" id="articles" data-mobile="${s.mobileFeed}">
    <div class="heading"><h2>${icon('feather')}${e(s.postTitle)}</h2>${tabs}</div>
    ${cards||'<p class="empty">暂时还没有文章。</p>'}
    ${!selected&&page===1&&visible.length>s.mobileLimit?`<button class="expand-posts" hidden>再看 ${visible.length-s.mobileLimit} 篇文章 ↓</button>`:''}${pager}
    ${posts.length?`<a href="/archive.html" class="archive-link">浏览全部 ${posts.length} 篇文章 ${icon('arrow')}</a>`:''}
  </section>`
}

export function render(path,data,getComments=()=>[],params=new URLSearchParams(),origin='',getLikes=()=>new Map()){
  const s=data.settings
  const projects=data.projects.filter(p=>!p.hidden)
  const posts=data.posts.filter(live).sort(byDate)
  const notes=publicNotes(data).sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned))
  const nav=s.nav.filter(item=>item.url!=='/guestbook')
  const searchLabel=s.showNotes?'搜索碎碎念、文章和项目':'搜索文章和项目'
  const github='https://github.com/'+encodeURIComponent(s.github)
  const ext='target="_blank" rel="noopener noreferrer"'
  const projectAttrs=p=>ext+(s.stats?' data-project="'+e(p.repo)+'"':'')
  const more=(page,label)=>`<a class="more" href="/${page}.html">${e(label)}${icon('arrow')}</a>`
  const row=p=>`<a class="project" href="${e(p.url||p.source)}" ${projectAttrs(p)}><span class="tile ${p.color}">${icon(p.icon)}</span><span><strong>${e(p.name)}</strong><small>${e(p.summary)}</small></span>${icon('out')}</a>`
  const meta=p=>`<div class="meta">${p.pinned?`<span class="tag pinned">${icon('pin')}置顶</span>`:''}<span class="tag ${p.category==='游戏随笔'?'mint':''}">${e(p.category)}</span>${s.showDate?`<time datetime="${p.date}">${icon('calendar')}${p.date.replaceAll('-','.')}</time>`:''}${s.showTime?`<span class="reading">${icon('clock')}${Math.max(1,Math.ceil(p.body.length/350))} 分钟</span>`:''}</div>`
  let title,main,description=s.tagline,cover=s.banner,article
  const home=path==='/'||path==='/index.html'
  const displayed=home&&s.showUpdates?notes.slice(0,1):path==='/notes'?notes:[]
  const likes=displayed.length?getLikes(displayed.map(n=>n.id)):new Map()
  const threads=new Map(displayed.filter(n=>noteDiscussion(s,n)).map(n=>['@note:'+n.id,[]]))
  if(threads.size)for(const c of getComments?.([...threads.keys()])||[])threads.get(c.slug)?.push(c)
  const renderNote=(n,preview=false)=>moment(s,n,projects.find(p=>p.repo===n.repo),projectAttrs,preview,likes.get(n.id),threads.get('@note:'+n.id))
  if(home){
    title=s.name
    const featured=projects.filter(p=>p.featured).slice(0,s.featured)
    const side=s.showProjects&&featured.length
    const updates=activity(s,notes,params.has('category')||params.has('page')?[]:posts,renderNote)
    const comments=commentListing(s,posts,notes,getComments)
    const belowAlbum=s.recentCommentPosition==='album'&&s.showPhotos
    const labels={fiora:'去聊天','roco-world':'翻相册','fiora-watch':'看电影','ip-query':'查 IP'}
    const quick=side&&s.showShortcuts&&featured.some(p=>p.url)?`<nav class="quick-projects wrap" aria-label="常用项目">${featured.slice(0,4).map(p=>`<a href="${e(p.url||p.source)}" ${projectAttrs(p)}><span class="tile ${p.color}">${icon(p.icon)}</span><span>${e(p.shortLabel||p.url&&Object.hasOwn(labels,p.repo)&&labels[p.repo]||p.name)}</span></a>`).join('')}</nav>`:''
    const album=s.showPhotos?slideshow(s):''
    const shortcuts=s.showShortcuts!==false?`<div class="shortcuts">
      ${notes.length?`<a href="/notes">${icon('chat')}碎碎念</a>`:''}
      ${posts.length?`<a href="#articles">${icon('book')}浏览文章</a>`:''}
      ${projects.length&&s.showProjects?`<a href="/projects.html">${icon('boxes')}我的项目</a>`:''}
    </div>`:''
    main=`${s.showHero?`<section class="hero">
      <img src="${e(s.banner)}" fetchpriority="high" alt=""><div class="wrap"><div class="signature"><h1><span>${e(s.name)}</span>
      ${s.showPlane?`<svg aria-hidden="true" viewBox="0 0 136 84" class="flight">
      <path d="M2 65C45 87 83 31 54 38S69 86 106 27" stroke="#427eb9" stroke-width="2.3" stroke-dasharray="5 7" stroke-linecap="round" fill="none"/>
      <path d="m83 15 50-12-21 40-9-17Z" fill="white" stroke="#2e70b5" stroke-width="2" stroke-linejoin="round"/>
      <path d="m103 26 30-23-35 18-2 16Z" fill="#8dcaff" stroke="#2e70b5" stroke-width="2" stroke-linejoin="round"/>
      </svg>`:''}</h1><p>${e(s.tagline)}</p>${shortcuts}</div></div>
      <svg class="tide" viewBox="0 0 1440 56" preserveAspectRatio="none" aria-hidden="true">
        <path opacity=".44" d="M0 11Q240 55 500 25T980 19T1440 5V56H0Z"/>
        <path d="M0 20Q225 55 510 32T955 29T1440 14V56H0Z"/>
      </svg></section>`:`<h1 class="sr-only">${e(s.name)}</h1>`}
    ${s.announcement?`<div class="wrap notice">${e(s.announcement)}</div>`:''}
    ${updates}
    ${quick}
    ${nowPanel(s)}
    <div class="wrap columns ${side||album?'':'solo'}">${homeFeed(posts,s,params,meta)}
      ${side||album?`<aside class="sidebar">${side?`<div class="heading"><h2>${icon('boxes')}${e(s.projectTitle)}</h2>${more('projects','全部项目')}</div><div class="featured">${featured.map(row).join('')}</div>`:''}${album}${belowAlbum?comments:''}</aside>`:''}
      ${belowAlbum?'':comments}</div>`
  }else if(data.lockedSlug){
    title='密码文章'
    main=`<div class="wrap inner narrow"><h1>这篇文章需要密码</h1><form class="reply unlock" data-slug="${e(data.lockedSlug)}"><input aria-label="文章密码" autocomplete="off" type="password" placeholder="输入作者分享的阅读密码" required maxlength="200"><button>阅读文章</button><output role="status"></output></form></div>`
  }else if(path==='/comments'&&s.showRecentComments){
    title='全部留言'
    const page=Number(params.get('page')||1)
    if(!Number.isSafeInteger(page)||page<1||page>1000000)return null
    const listing=commentListing(s,posts,notes,getComments,page)
    if(page>1&&!listing)return null
    main=`<div class="wrap inner narrow comment-archive"><h1>全部留言</h1>${listing||'<p>还没有公开留言。</p>'}</div>`
  }else if(path==='/notes'&&s.showNotes){
    title='碎碎念'
    main=`<div class="wrap inner narrow note-stream"><h1>碎碎念</h1>
      ${notes.map(n=>renderNote(n)).join('')||'<p>还没有碎碎念。</p>'}</div>`
  }else if(path==='/guestbook'&&s.guestbook){
    title='留言板'
    main=`<div class="wrap inner narrow"><h1>留言板</h1><p>路过苹果园，留一句想说的话吧。</p>${s.showRecentComments?'<a class="more" href="/comments">浏览全部公开留言与文章评论 →</a>':''}${messages('@guestbook',getComments('@guestbook'))}</div>`
  }else if(path==='/projects.html'){
    title='全部项目'
    main=`<div class="wrap inner"><h1>全部项目</h1><div class="filters" hidden>${['全部',...new Set(projects.map(p=>p.group))].map((g,i)=>`<button data-group="${i?e(g):''}" aria-pressed="${!i}">${e(g)}</button>`).join('')}</div>
    <div class="grid">${projects.map(p=>{
      const related=posts.find(x=>x.repo===p.repo)
      return `<section data-category="${e(p.group)}">${row(p)}<p>${e(p.description)}</p><div class="bottom">${p.url?`<a class="visit" href="${e(p.url)}" ${projectAttrs(p)}>访问网站 ${icon('out')}</a>`:''}${p.source?`<a href="${e(p.source)}" ${ext}>${icon('github')}源码</a>`:''}${related?more(related.slug,'相关文章'):''}</div></section>`
    }).join('')}</div></div>`
  }else if(path==='/about.html'){
    title='关于'
    main=`<div class="wrap inner narrow prose"><h1>你好，我是${e(s.name)}。</h1><img class="wide" src="${e(s.banner)}" alt=""><div id="now">${nowPanel(s,true)}</div>${markdown(s.about).replaceAll('{{site}}',()=>e(s.site))}
    ${s.friends.length?`<h2>友情链接</h2><p>${s.friends.map(l=>`<a href="${e(l.url)}" ${ext}>${e(l.name)}</a>`).join('　')}</p>`:''}</div>`
  }else if(path==='/archive.html'){
    title='文章归档'
    const categories=[...new Set(posts.flatMap(p=>[p.category,...p.tags.split(/[,，]/).map(t=>t.trim()).filter(Boolean)]))]
    main=`<div class="wrap inner narrow"><h1>文章归档</h1>
    <div class="filters">${['全部',...categories].map((c,i)=>`<button data-group="${i?e(c):''}" aria-pressed="${!i}">${e(c)}</button>`).join('')}</div>
    ${timeline(posts)}</div>`
  }else{
    const p=posts.find(x=>path==='/'+x.slug+'.html')
    if(!p)return null
    const project=projects.find(x=>x.repo===p.repo)
    article=p
    title=p.title; description=p.intro;cover=listed(p)?'/share/'+p.slug+'.jpg':s.banner
    const index=posts.indexOf(p)
    const adjacent=(post,label)=>post?`<a href="/${post.slug}.html"><small>${label}</small>${e(post.title)}</a>`:'<span></span>'
    const related=posts.filter((item,i)=>Math.abs(i-index)>1&&(item.category===p.category||p.repo&&item.repo===p.repo)).slice(0,3)
    const series=p.series?posts.filter(other=>other.series===p.series).reverse():[]
    main=`<article class="wrap inner narrow prose">${meta(p)}<h1>${e(p.title)}</h1>${p.cover?`<img class="wide ratio-${e(p.coverRatio||'wide')}" style="${focus(p)}" src="${e(p.cover)}" alt="">`:''}
      <div class="article-body">${markdown(p.body)}</div>
      ${series.length?`<section class="series"><h2>系列 · ${e(p.series)}</h2>${series.map((post,n)=>`<a href="/${post.slug}.html" ${post===p?'aria-current="page"':''}>${n+1}. ${e(post.title)}</a>`).join('')}</section>`:''}
      <div class="share-actions"><button class="copy-post" hidden>${icon('out')} 复制文章链接</button>
      ${listed(p)?`<a href="${cover}" download="${p.slug}.jpg">下载分享卡片</a>`:''}</div>
      <div class="topics">${p.tags.split(/[,，]/).map(t=>t.trim()).filter(Boolean).map(t=>`<a href="/archive.html?group=${encodeURIComponent(t)}">#${e(t)}</a>`).join('')}</div>
      ${project?row(project):''}
      ${posts.length>1?`<nav class="neighbors">${adjacent(posts[index-1],'上一篇')}${adjacent(posts[index+1],'下一篇')}</nav>`:''}
      ${related.length?`<h2>相关文章</h2>${related.map(item=>more(item.slug,item.title)).join('')}`:''}
      ${more('archive','返回文章归档')}
      ${s.comments&&p.allowComments?`<h2>留言</h2>${messages(p.slug,getComments(p.slug))}`:''}</article>`
  }
  const privatePage=data.lockedSlug||article&&!listed(article)
  const canonical=origin+(home?'/':path)
  return `<!doctype html><html lang="zh-CN" data-default="${s.theme}" data-switch="${s.showTheme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${e(title)} · ${e(s.site)}</title><meta name="description" content="${e(description)}"><link rel="icon" href="${e(s.logo)}">
    <link rel="alternate" type="application/rss+xml" title="${e(s.site)}" href="/rss.xml">
    ${privatePage?'<meta name="robots" content="noindex,nofollow">':article||(!params.size&&origin.startsWith('https://'))?`<link rel="canonical" href="${e(canonical)}">`:''}
    ${article&&!privatePage?`<meta property="og:type" content="article"><meta property="og:url" content="${e(canonical)}"><meta property="og:site_name" content="${e(s.site)}">
    <meta property="article:published_time" content="${article.publishAt}:00+08:00"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">`:''}
    <meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(description)}"><meta property="og:image" content="${e(origin+cover)}">
    <link rel="stylesheet" href="/assets/site.css"><script src="/assets/theme.js"></script><style>
    :root{--blue:${s.accent};--width:${s.width}px;--round:${s.radius}px;--height:${s.heroHeight}vw;--focus:${s.position}%}
    .signature{color:${s.heroColor}}.signature h1{${s.font==='kai'?'':'font-family:'+(s.font==='sans'?'sans-serif':'serif')}}
    .hero img{filter:brightness(${100-s.shade}%)}.wide,.grid section,.tile{border-radius:var(--round)}
    </style><script defer src="/assets/site.js"></script></head>
    <body class="${home?'home':''}"${data.issueView?` data-view="${data.issueView(article?.slug)}"`:''}><a class="skip" href="#main">跳到正文</a>
    <header><div class="wrap bar"><a href="/" class="brand"><img src="${e(s.logo)}" width="34" height="34" alt=""><span>${e(s.site)}</span></a>
    <nav class="nav" aria-label="主导航" id="navigation">${nav.map(l=>`<a href="${e(l.url)}" ${(l.url===path||(home&&l.url==='/'))?'aria-current="page"':''}>${e(l.name)}</a>`).join('')}</nav>
    <div class="actions"><button id="openSearch" aria-label="搜索" title="${searchLabel} (/)" ${s.showSearch?'':'hidden'}>${icon('search')}</button><button id="theme" aria-label="切换主题" ${s.showTheme?'':'hidden'}>${icon('moon')}${icon('sun')}</button>${s.showGithub?`<a href="${github}" ${ext} aria-label="GitHub">${icon('github')}</a>`:''}
    ${s.guestbook?`<a class="guestbook-entry" href="/guestbook"${path==='/guestbook'?' aria-current="page"':''}>${icon('chat')}留言板</a>`:''}
    <a class="admin-entry" href="/admin/" aria-label="管理后台" rel="nofollow">${icon('admin')}<span><span class="expanded-label">管理</span>后台</span></a>
    ${nav.length?`<button id="menu" aria-controls="navigation" aria-label="导航菜单" aria-expanded="false">${icon('menu')}${icon('close')}</button>`:''}</div></div></header>
    <main id="main">${main}</main><footer><div class="wrap"><span>${e(s.footer||'© '+new Date().getFullYear()+' '+s.name)}</span><a href="/rss.xml" aria-label="订阅公开文章 RSS">RSS</a>${s.showNotes?'<a href="/notes">碎碎念</a>':''}${s.guestbook?'<a href="/guestbook">留言板</a>':''}${s.showGithub?`<a href="${github}" ${ext}>GitHub ${icon('out')}</a>`:''}</div></footer>
    <dialog aria-label="搜索"><form method="dialog">${icon('search')}<input autofocus type="search" aria-label="${searchLabel}" maxlength="120" placeholder="${searchLabel}…"><button aria-label="关闭">${icon('close')}</button></form><div id="matches" aria-live="polite"></div></dialog>
    ${s.showBackTop?`<button class="backtop" aria-label="返回顶部" title="返回顶部" hidden>${icon('plane')}</button>`:''}
    </body></html>`
}
