import { icon } from './icons.mjs'
import { esc as e, markdown, live } from './model.mjs'

const byDate=(a,b)=>b.publishAt.localeCompare(a.publishAt)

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
  return hits.sort((a,b)=>a.rank-b.rank).slice(0,30)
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
  const cards=visible.map((p,index)=>`<article><a class="post" href="/${p.slug}.html">
    ${p.cover?`<div class="cover"><img src="${e(p.cover)}" alt="" decoding="async" ${index>0?'loading="lazy"':''}></div>`:''}
    <div class="summary">${meta(p)}<h3>${e(p.title)}</h3>${p.intro?`<p>${e(p.intro)}</p>`:''}</div>
  </a></article>`).join('')
  const pager=pages>1?`<div class="pager">
    ${page>1?`<a rel="prev" href="${homeURL(category,page-1)}">${icon('arrow')}上一页</a>`:'<span></span>'}
    <span>${page} / ${pages}</span>
    ${page<pages?`<a rel="next" href="${homeURL(category,page+1)}">下一页${icon('arrow')}</a>`:'<span></span>'}
  </div>`:''
  return `<section class="feed" id="articles">
    <div class="heading"><h2>${icon('feather')}${e(s.postTitle)}</h2>${tabs}</div>
    ${cards||'<p class="empty">暂时还没有文章。</p>'}${pager}
    ${posts.length?`<a href="/archive.html" class="archive-link">浏览全部 ${posts.length} 篇文章 ${icon('arrow')}</a>`:''}
  </section>`
}

export function render(path,data,getComments,params=new URLSearchParams()){
  const s=data.settings
  const projects=data.projects.filter(p=>!p.hidden)
  const posts=data.posts.filter(live).sort(byDate)
  const github='https://github.com/'+encodeURIComponent(s.github)
  const ext='target="_blank" rel="noopener noreferrer"'
  const more=(page,label)=>`<a class="more" href="/${page}.html">${e(label)}${icon('arrow')}</a>`
  const row=p=>`<a class="project" href="${e(p.url||p.source)}" ${ext}><span class="tile ${p.color}">${icon(p.icon)}</span><span><strong>${e(p.name)}</strong><small>${e(p.summary)}</small></span>${icon('out')}</a>`
  const meta=p=>`<div class="meta">${p.pinned?`<span class="tag pinned">${icon('pin')}置顶</span>`:''}<span class="tag ${p.category==='游戏随笔'?'mint':''}">${e(p.category)}</span>${s.showDate?`<time datetime="${p.date}">${icon('calendar')}${p.date.replaceAll('-','.')}</time>`:''}${s.showTime?`<span class="reading">${icon('clock')}${Math.max(1,Math.ceil(p.body.length/350))} 分钟</span>`:''}</div>`
  let title,main,description=s.tagline
  const home=path==='/'||path==='/index.html'
  if(home){
    title=s.name
    const featured=projects.filter(p=>p.featured).slice(0,s.featured)
    const side=s.showProjects&&featured.length
    const shortcuts=s.showShortcuts!==false?`<div class="shortcuts">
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
    <div class="wrap columns ${side?'':'solo'}">${homeFeed(posts,s,params,meta)}
      ${side?`<aside><div class="heading"><h2>${icon('boxes')}${e(s.projectTitle)}</h2>${more('projects','全部项目')}</div><div class="featured">${featured.map(row).join('')}</div></aside>`:''}</div>`
  }else if(path==='/projects.html'){
    title='全部项目'
    main=`<div class="wrap inner"><h1>全部项目</h1><div class="filters" hidden>${['全部',...new Set(projects.map(p=>p.group))].map((g,i)=>`<button data-group="${i?e(g):''}" aria-pressed="${!i}">${e(g)}</button>`).join('')}</div>
    <div class="grid">${projects.map(p=>{
      const related=posts.find(x=>x.repo===p.repo)
      return `<section data-category="${e(p.group)}">${row(p)}<p>${e(p.description)}</p><div class="bottom">${p.source?`<a href="${e(p.source)}" ${ext}>${icon('github')}源码</a>`:''}${related?more(related.slug,'相关文章'):''}</div></section>`
    }).join('')}</div></div>`
  }else if(path==='/about.html'){
    title='关于'
    main=`<div class="wrap inner narrow prose"><h1>你好，我是${e(s.name)}。</h1><img class="wide" src="${e(s.banner)}" alt="">${markdown(s.about)}
    ${s.friends.length?`<h2>友情链接</h2><p>${s.friends.map(l=>`<a href="${e(l.url)}" ${ext}>${e(l.name)}</a>`).join('　')}</p>`:''}</div>`
  }else if(path==='/archive.html'){
    title='文章归档'
    const categories=[...new Set(posts.flatMap(p=>[p.category,...p.tags.split(/[,，]/).map(t=>t.trim()).filter(Boolean)]))]
    main=`<div class="wrap inner narrow"><h1>文章归档</h1>
    <div class="filters">${['全部',...categories].map((c,i)=>`<button data-group="${i?e(c):''}" aria-pressed="${!i}">${e(c)}</button>`).join('')}</div>
    ${posts.map(p=>`<a class="entry" data-topics="${e(JSON.stringify([p.category,...p.tags.split(/[,，]/).map(t=>t.trim())]))}" href="/${p.slug}.html"><time>${p.date}</time><strong>${e(p.title)}</strong>${icon('arrow')}</a>`).join('')||'暂无文章'}</div>`
  }else{
    const p=posts.find(x=>path==='/'+x.slug+'.html')
    if(!p)return null
    const project=projects.find(x=>x.repo===p.repo)
    title=p.title; description=p.intro
    main=`<article class="wrap inner narrow prose">${meta(p)}<h1>${e(p.title)}</h1>${p.cover?`<img class="wide" src="${e(p.cover)}" alt="">`:''}
      ${markdown(p.body)}<p>${p.tags.split(/[,，]/).map(t=>t.trim()).filter(Boolean).map(t=>'#'+e(t)).join('　')}</p>
      ${project?row(project):''}${more('archive','返回文章归档')}
      ${s.comments&&p.allowComments?`<h2>留言</h2>${getComments(p.slug).map(c=>`<div class="message"><strong>${e(c.author)}</strong><p>${e(c.body)}</p></div>`).join('')}
      <form class="reply" data-slug="${p.slug}"><input name="author" placeholder="昵称" maxlength="40" required><textarea name="body" maxlength="1000" required placeholder="写下留言，审核后公开"></textarea><button>提交留言</button><output></output></form>`:''}</article>`
  }
  return `<!doctype html><html lang="zh-CN" data-default="${s.theme}" data-switch="${s.showTheme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${e(title)} · ${e(s.site)}</title><meta name="description" content="${e(description)}"><link rel="icon" href="${e(s.logo)}">
    <link rel="stylesheet" href="/assets/site.css"><script src="/assets/theme.js"></script><style>
    :root{--blue:${s.accent};--width:${s.width}px;--round:${s.radius}px;--height:${s.heroHeight}vw;--focus:${s.position}%}
    .signature{color:${s.heroColor}}.signature h1{${s.font==='kai'?'':'font-family:'+(s.font==='sans'?'sans-serif':'serif')}}
    .hero img{filter:brightness(${100-s.shade}%)}.wide,.grid section,.tile{border-radius:var(--round)}
    </style><script defer src="/assets/site.js"></script></head>
    <body class="${home?'home':''}"><a class="skip" href="#main">跳到正文</a>
    <header><div class="wrap bar"><a href="/" class="brand"><img src="${e(s.logo)}" width="34" height="34" alt=""><span>${e(s.site)}</span></a>
    <nav class="nav" aria-label="主导航" id="navigation">${s.nav.map(l=>`<a href="${e(l.url)}" ${(l.url===path||(home&&l.url==='/'))?'aria-current="page"':''}>${e(l.name)}</a>`).join('')}</nav>
    <div class="actions"><button id="openSearch" aria-label="搜索" title="搜索文章和项目 (/)" ${s.showSearch?'':'hidden'}>${icon('search')}</button><button id="theme" aria-label="切换主题" ${s.showTheme?'':'hidden'}>${icon('moon')}${icon('sun')}</button>${s.showGithub?`<a href="${github}" ${ext} aria-label="GitHub">${icon('github')}</a>`:''}
    <a class="admin-entry" href="/admin/" aria-label="管理后台" rel="nofollow">${icon('admin')}<span><span class="expanded-label">管理</span>后台</span></a>
    ${s.nav.length?`<button id="menu" aria-controls="navigation" aria-label="导航菜单" aria-expanded="false">${icon('menu')}${icon('close')}</button>`:''}</div></div></header>
    <main id="main">${main}</main><footer><div class="wrap"><span>${e(s.footer||'© '+new Date().getFullYear()+' '+s.name)}</span>${s.showGithub?`<a href="${github}" ${ext}>GitHub ${icon('out')}</a>`:''}</div></footer>
    <dialog aria-label="搜索"><form method="dialog">${icon('search')}<input autofocus type="search" aria-label="搜索文章和项目" maxlength="120" placeholder="搜索文章和项目…"><button aria-label="关闭">${icon('close')}</button></form><div id="matches" aria-live="polite"></div></dialog>
    </body></html>`
}
