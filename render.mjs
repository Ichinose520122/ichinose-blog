import { icon } from './icons.mjs'
import { esc as e, markdown, live } from './model.mjs'

export function render(path,data,getComments){
  const s=data.settings
  const projects=data.projects.filter(p=>!p.hidden)
  const posts=data.posts.filter(live).sort((a,b)=>b.publishAt.localeCompare(a.publishAt))
  const github='https://github.com/'+encodeURIComponent(s.github)
  const ext='target="_blank" rel="noopener noreferrer"'
  const search=[
    ...posts.map(p=>({title:p.title,kind:'文章',url:'/'+p.slug+'.html',text:[p.category,p.tags,p.intro,p.body].join(' ')})),
    ...projects.map(p=>({title:p.name,kind:'项目',url:p.url||p.source,text:[p.repo,p.summary,p.group,p.description].join(' ')}))
  ]
  const more=(page,label)=>`<a class="more" href="/${page}.html">${e(label)}${icon('arrow')}</a>`
  const row=p=>`<a class="project" href="${e(p.url||p.source)}" ${ext}><span class="tile ${p.color}">${icon(p.icon)}</span><span><strong>${e(p.name)}</strong><small>${e(p.summary)}</small></span>${icon('out')}</a>`
  const meta=p=>`<div class="meta">${p.pinned?'<span class="tag">置顶</span>':''}<span class="tag ${p.category==='游戏随笔'?'mint':''}">${e(p.category)}</span>${s.showDate?`<time>${icon('calendar')}${p.date.replaceAll('-','.')}</time>`:''}${s.showTime?`<span class="reading">${icon('clock')}${Math.max(1,Math.ceil(p.body.length/350))} 分钟</span>`:''}</div>`
  let title,main,description=s.tagline
  if(path==='/'||path==='/index.html'){
    title=s.name
    const featured=projects.filter(p=>p.featured).slice(0,s.featured)
    const side=s.showProjects&&featured.length
    main=`${s.showHero?`<section class="hero">
      <img src="${e(s.banner)}" fetchpriority="high" alt=""><div class="wrap"><div class="signature"><h1>${e(s.name)}
      ${s.showPlane?`<svg aria-hidden="true" viewBox="0 0 136 84" class="flight">
      <path d="M2 65C45 87 83 31 54 38S69 86 106 27" stroke="#427eb9" stroke-width="2.3" stroke-dasharray="5 7" stroke-linecap="round" fill="none"/>
      <path d="m83 15 50-12-21 40-9-17Z" fill="white" stroke="#2e70b5" stroke-width="2" stroke-linejoin="round"/>
      <path d="m103 26 30-23-35 18-2 16Z" fill="#8dcaff" stroke="#2e70b5" stroke-width="2" stroke-linejoin="round"/>
      </svg>`:''}</h1><p>${e(s.tagline)}</p></div></div></section>`:''}
    ${s.announcement?`<div class="wrap notice">${e(s.announcement)}</div>`:''}
    <div class="wrap columns ${side?'':'solo'}"><section>
      <div class="heading"><h2>${icon('pen')}${e(s.postTitle)}</h2>${more('archive','文章归档')}</div>
      ${posts.slice().sort((a,b)=>Number(b.pinned)-Number(a.pinned)).slice(0,s.limit).map(p=>`<article><a class="post" href="/${p.slug}.html">
        ${p.cover?`<img class="cover" src="${e(p.cover)}" alt="">`:''}<div>${meta(p)}<h3>${e(p.title)}</h3><p>${e(p.intro)}</p></div></a></article>`).join('')||'<p>暂时还没有文章。</p>'}
      </section>${side?`<aside><div class="heading"><h2>${icon('folder')}${e(s.projectTitle)}</h2>${more('projects','全部项目')}</div>${featured.map(row).join('')}</aside>`:''}</div>`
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
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${e(title)} · ${e(s.site)}</title><meta name="description" content="${e(description)}"><link rel="icon" href="${e(s.logo)}">
    <link rel="stylesheet" href="/assets/site.css"><style>
    :root{--blue:${s.accent}}.wrap{max-width:${s.width}px}.narrow{max-width:760px}
    .signature{color:${s.heroColor}}.signature h1{${s.font==='kai'?'':'font-family:'+(s.font==='sans'?'sans-serif':'serif')}}
    .hero img{object-position:${s.position}% center;filter:brightness(${100-s.shade}%)}.cover,.wide,.grid section,.tile{border-radius:${s.radius}px}
    @media(min-width:1051px){.hero{height:max(250px,${s.heroHeight}vw)}.hero img{object-position:50% center}}
    </style><script defer src="/assets/site.js"></script></head>
    <body data-theme-default="${s.theme}"><header><div class="wrap bar"><a href="/" class="brand"><img src="${e(s.logo)}" width="34" height="34" alt="">${e(s.site)}</a>
    <nav>${s.nav.map(l=>`<a href="${e(l.url)}" ${l.url===path?'aria-current="page"':''}>${e(l.name)}</a>`).join('')}</nav>
    <div class="actions"><button id="openSearch" aria-label="搜索" ${s.showSearch?'':'hidden'}>${icon('search')}</button><button id="theme" ${s.showTheme?'':'hidden'}>${icon('moon')}${icon('sun')}</button>${s.showGithub?`<a href="${github}" ${ext} aria-label="GitHub">${icon('github')}</a>`:''}</div></div></header>
    <main>${main}</main><footer><div class="wrap"><span>${e(s.footer||'© '+new Date().getFullYear()+' '+s.name)}</span>${s.showGithub?`<a href="${github}" ${ext}>GitHub ${icon('out')}</a>`:''}</div></footer>
    <dialog aria-label="搜索"><form method="dialog">${icon('search')}<input autofocus type="search" placeholder="搜索文章和项目…"><button aria-label="关闭">${icon('close')}</button></form><div id="matches"></div></dialog>
    <script type="application/json" id="searchData">${JSON.stringify(s.showSearch?search:[]).replaceAll('<','\\u003c')}</script></body></html>`
}
