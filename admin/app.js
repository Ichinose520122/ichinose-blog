'use strict'
import {applyChange} from './changes.js'
import {saveLocal,removeLocal,localCopies} from './recovery.js'
const $=(s,n=document)=>n.querySelector(s), $$=(s,n=document)=>[...n.querySelectorAll(s)]
const app=$('#app'),picker=$('#picker')
const e=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const i=(name,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${icons[name]}</svg>`
const btn=(action,label,icon='',cls='',title=label)=>`<button type="button" data-act="${e(action)}" class="${cls}" title="${e(title)}" aria-label="${e(title)}">${icon?i(icon):''}${e(label)}</button>`
const mini=(act,icon,title)=>btn(act,'',icon,'mini',title)
const field=(name,label,value='',type='text',attrs='')=>`<label>${label}<input name="${name}" type="${type}" value="${e(value)}" ${attrs}></label>`
const area=(name,label,value,rows=4)=>`<label>${label}<textarea name="${name}" rows="${rows}">${e(value)}</textarea></label>`
const select=(name,label,value,opts)=>`<label>${label}<select name="${name}">${opts.map(o=>{const [v,l]=typeof o==='string'?[o,o]:o;return `<option value="${e(v)}" ${v===value?'selected':''}>${e(l)}</option>`}).join('')}</select></label>`
const toggle=(key,label,yes)=>`<label class="switch">${label}<input name="${key}" type="checkbox" ${yes?'checked':''}></label>`
const link=(url,label,icon='ArrowUpRight')=>`<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(label)}${i(icon,16)}</a>`
const size=n=>n>1048576?(n/1048576).toFixed(1)+' MB':Math.ceil(n/1024)+' KB'
const clock=()=>new Date(Date.now()+28800000).toISOString().slice(0,16)
const state=p=>p.status==='scheduled'&&p.publishAt<=clock()?'published':p.status
const statuses={published:'已发布',draft:'草稿',scheduled:'定时发布',trash:'回收站'}
const badge=p=>`<span class="badge ${state(p)}">${statuses[state(p)]}</span>`
const panel=(title,body,extra='',cls='')=>`<section class="card ${cls}"><div class="cardhead"><h2>${title}</h2>${extra}</div>${body}</section>`
const top=(title,actions='')=>`<div class="top"><h1>${title}</h1><div class="inline">${actions}</div></div>`
const empty=(t='暂无内容')=>`<p class="empty">${t}</p>`
const write=()=>btn('new','写文章','PenLine','primary')
const save=()=>btn('save','保存更改','Save','primary')
const routes={home:['LayoutDashboard','概览'],posts:['FileText','文章管理'],notes:['PenLine','碎碎念'],tags:['Tags','分类与标签'],comments:['MessageCircle','留言管理'],media:['Images','图片库'],projects:['Blocks','项目管理'],profile:['Settings','站点资料'],style:['Palette','外观设置'],links:['Link2','导航与友链'],system:['Database','数据与安全']}
let S,d,s,page,id,filter='',dirty=false,bufferTimer,previewTimer,noticeTimer,editing,previewSeq=0,queue=Promise.resolve(),pending=false
let rich=null,cleanupToken
const fieldsNow={nowPlaying:'最近在玩',nowListening:'最近在听',nowBuilding:'最近在做',nowWatching:'最近在看',nowNext:'接下来的计划'}
const thumb=url=>url.startsWith('/media/')?url+'?variant=thumb':url
function toast(msg){
  clearTimeout(noticeTimer)
  ;(picker.open?picker:document.body).append($('#toast'))
  $('#toast').textContent=msg;$('#toast').classList.add('on')
  noticeTimer=setTimeout(()=>$('#toast').classList.remove('on'),3500)
}
async function api(path,payload){
  const opt=payload===undefined?{}:{method:'POST',headers:{'X-Ringo':'1','Content-Type':'application/json'},body:JSON.stringify(payload)}
  const res=await fetch('/api/'+path,opt), json=await res.json()
  if(!res.ok){
    if(res.status===401&&path!=='login'&&path!=='password')toast('登录已过期，请在新标签页登录后重试')
    throw Object.assign(Error(json.error),{status:res.status,conflict:json.conflict,slug:json.slug})
  }
  return json
}
function assign(x){S=x;d=S.data;s=d.settings}
async function refresh(){assign(await api('state'))}
function login(setup){
  app.innerHTML=`<div class="login"><form id="login"><div class="loginpic"></div><div class="auth">
    <h1><img src="/assets/apple.svg" width="34">${setup?'设置管理密码':'登录管理后台'}</h1>
    <p>${setup?'首次使用，请设置至少 12 个字符的密码。':'输入密码，继续管理你的博客。'}</p>
    ${field('password','管理密码','','password',`required minlength="12" maxlength="200" autocomplete="${setup?'new':'current'}-password"`)}
    ${setup?field('again','确认密码','','password','required autocomplete="new-password"'):''}
    <button class="primary">${setup?'创建密码并进入后台':'登录'} ${i('ArrowRight')}</button><a href="/">返回博客首页</a></div></form></div>`
  $('#login').onsubmit=async ev=>{
    ev.preventDefault()
    const f=ev.target
    if(setup&&f.password.value!==f.again.value)return toast('两次输入的密码不一致')
    try{await api('login',{setup,password:f.password.value});await refresh();startPage()}catch(err){toast(err.message)}
  }
}
window.addEventListener('hashchange',()=>{if(S&&!pending)startPage()})
function startPage(){
  if(location.hash==='#project-urls')go('projects','','urls')
  else{
    const [route,key]=location.hash.slice(1).split('/')
    if(route==='edit'&&/^[a-z0-9-]{1,100}$/.test(key)&&(S.buffers.some(b=>b.id===key)||d.posts.some(p=>p.slug===key&&p.status!=='trash')||key.startsWith('post-')))go('edit',key)
    else go(Object.hasOwn(routes,route)?route:'home')
  }
}
function go(next,key='',tab='',recovery=null){
  if(dirty&&!confirm(page==='edit'?'离开编辑页？请确认自动暂存已经完成。':'放弃未保存的修改？'))return
  flushLocal()
  clearTimeout(retryTimer)
  rich?.destroy();rich=null;previewSeq++
  app.classList.remove('focused')
  clearTimeout(bufferTimer);clearTimeout(previewTimer);dirty=false;filter=tab;page=next;id=key
  const hash=page==='projects'&&filter==='urls'?'project-urls':page==='edit'?'edit/'+id:page==='project'?'projects':page==='note'?'notes':page
  history.replaceState(null,'',location.pathname+(page==='home'?'':'#'+hash))
  const nav=Object.entries(routes).map(([k,[ico,label]])=>`${k==='posts'?'<small>内容管理</small>':k==='profile'?'<small>网站设置</small>':''}<button data-act="go:${k}" class="${k===page||(page==='edit'&&k==='posts')||(page==='project'&&k==='projects')?'active':''}">${i(ico,19)}${label}${k==='comments'&&S.comments.some(c=>!c.approved)?'<b>'+S.comments.filter(c=>!c.approved).length+'</b>':''}</button>`).join('')
  const name=routes[page]?.[1]||(page==='edit'?'文章编辑器':page==='note'?'编辑碎碎念':'编辑项目')
  document.title=name+' · '+s.site
  app.classList.remove('open')
  app.innerHTML=`<div class="shade" data-act="menu"></div><aside><div class="brand"><img src="${e(s.logo)}" alt="">${e(s.site)}</div>
    <nav>${nav}</nav><div class="logout">${btn('logout','退出登录','LogOut')}</div></aside>
    <div class="body"><header><div class="inline">${btn('menu','','Menu','mobile mini','打开菜单')}<span>管理后台</span>${i('ChevronRight',15)}<strong>${name}</strong></div>
    <div class="inline">${link('/','查看网站','ExternalLink')}<div class="avatar" title="${e(s.name)}"></div><strong>${e(s.name)}</strong></div></header><main></main></div>`
  restoring=recovery
  if(restoring)restoring.review=true
  $('main').innerHTML=({home,posts,notes,note,media,projects,profile,style,links,edit,project,comments,system,tags})[page]()
  if(page==='edit'){
    preview()
    if(restoring){
      dirty=true
      $('#auto').textContent='已载入本机副本，确认后请点击立即暂存'
    }
    const box=$('textarea[name=body]'),previewBox=$('#preview')
    box.onscroll=()=>previewBox.scrollTop=box.scrollTop/Math.max(1,box.scrollHeight-box.clientHeight)*(previewBox.scrollHeight-previewBox.clientHeight)
  }
  if(page==='projects'&&filter==='urls')checkWebsites()
  window.scrollTo(0,0)
}
function dashboard(){
  const days=Array.from({length:30},(_,n)=>new Date(Date.parse(S.now.slice(0,10))-(29-n)*86400000).toISOString().slice(0,10))
  const {daily,views,visitorsSince,visitorDays}=S.stats
  const counts=days.map(day=>daily.find(row=>row.day===day)?.n||0)
  const visitors=days.map(day=>day<visitorsSince?null:daily.find(row=>row.day===day)?.visitors||0)
  const high=Math.max(1,...counts),pending=S.comments.filter(c=>!c.approved).length
  function metric(label,values,total,unit,cls){
    const summary=[values.at(-1),values.at(-2),values.reduce((sum,n)=>sum+(n||0),0),total]
    return `<tr class="${cls}"><th scope="row">${label}</th>${summary.map((n,i)=>
      `<td>${n===null?'—':n.toLocaleString()+`<small>${unit==='人'&&i>=2?'人次':unit}</small>`}</td>`).join('')}</tr>`
  }
  const bar=(value,cls)=>`<i class="${cls}${value?'':' zero'}" style="height:${100*value/high}%"></i>`
  return `<div class="dash"><div>${panel('访问趋势',`<table class="visit-summary" aria-label="访客数及有效浏览量">
    <thead><tr><th>指标</th><th>今天</th><th>昨天</th><th>近 30 天</th><th>累计</th></tr></thead>
    <tbody>${metric('独立访客',visitors,visitorDays,'人','uv')}${metric('有效浏览',counts,views,'次','pv')}</tbody></table>
    <div class="trend">${days.map((day,n)=>`<span tabindex="0" aria-label="${day} · 访客 ${visitors[n]??'—'} · 浏览 ${counts[n]}">
      ${bar(visitors[n],'uv')}${bar(counts[n],'pv')}</span>`).join('')}</div>
    <div class="foot"><small>${days[0]}</small><small>${days.at(-1)}</small></div>
    <small>访客自 ${visitorsSince} 起统计，同一浏览器每天计 1 人。跨天按每日人数相加，统计前的日期显示“—”。</small>
    <small>前台停留 5 秒或主动操作计一次浏览。同一标签页 30 秒内重复浏览同一页只算一次。已登录管理员不计入。</small>
    ${S.stats.legacyViews?`<details class="legacy-views"><summary>旧版记录 · ${S.stats.legacyViews.toLocaleString()} 次页面请求</summary>
      <small>旧版按请求计数，可能包含自动探测，已与有效浏览分开。以下为旧版文章请求数。</small>
      ${S.stats.legacyArticles.map(row=>`<div class="measure"><span>${e(d.posts.find(p=>p.slug===row.slug)?.title||row.slug)}</span><b>${row.n}</b></div>`).join('')}</details>`:''}`,`<small>${s.stats?'最近 30 天 · 北京时间':'统计已关闭'}</small>`)}</div>
    <div>${panel('待办与存储',`<div class="worklinks">${btn('go:comments','待审留言　'+pending,'MessageCircle')}${btn('go:posts:scheduled','定时文章　'+d.posts.filter(p=>state(p)==='scheduled').length,'CalendarClock')}${btn('go:media','图片占用　'+size(S.media.reduce((n,m)=>n+m.size,0)),'Images')}${btn('go:profile','更新个人近况','Activity')}</div>`)}</div></div>`
}
function rankings(){
  function list(items,labels){
    return items.filter(item=>labels.has(item.repo??item.slug)).slice(0,5).map(item=>`<div class="measure"><span>${e(labels.get(item.repo??item.slug))}</span><b>${item.n}</b></div>`).join('')||empty('暂时没有记录')
  }
  return `<div class="twocol">${panel('文章阅读',list(S.stats.articles||[],new Map(d.posts.map(p=>[p.slug,p.title]))),'<small>累计有效浏览</small>')}
    ${panel('项目访问',list(S.stats.projects||[],new Map(d.projects.map(p=>[p.repo,p.name]))),'<small>入口点击次数</small>')}</div>`
}
function home(){
  const published=d.posts.filter(p=>state(p)==='published').length
  const cards=[['文章总数',d.posts.filter(p=>p.status!=='trash').length,'FileText','posts','blue'],['已发布',published,'CircleCheck','posts:published','green'],['草稿箱',d.posts.filter(p=>p.status==='draft').length,'FilePenLine','posts:draft','gold'],['项目总数',d.projects.length,'Blocks','projects','purple']]
  return `<section class="welcome"><h1>欢迎回来，${e(s.name)}</h1><p>${clock().slice(0,10).replace('-',' 年 ').replace('-',' 月 ')} 日　${['星期日','星期一','星期二','星期三','星期四','星期五','星期六'][new Date(clock().slice(0,10)).getUTCDay()]}</p>
  <div class="inline">${btn('go:note','发碎碎念','MessageCircle','primary')}${btn('new','写文章','PenLine')}</div></section>
  <div class="stats">${cards.map(([title,n,icon,r,c])=>`<button data-act="go:${r}"><span class="tile ${c}">${i(icon,23)}</span><span>${title}<b>${n}</b></span>${i('ChevronRight',16)}</button>`).join('')}</div>
  ${dashboard()}<div class="dash"><div>${panel('近期文章',postList(d.posts.filter(p=>p.status!=='trash').slice().sort((a,b)=>b.publishAt.localeCompare(a.publishAt)).slice(0,5),true),btn('go:posts','全部文章','ArrowRight','plain reverse'))}
  ${recoveryList()}${S.buffers.length?buffers():''}</div><div>${panel('快捷操作',`<div class="quick">${[['new','写文章','PenLine'],['go:media','上传图片','ImagePlus'],['addproject','添加项目','Blocks'],['go:style','调整外观','Palette'],['go:projects:urls','项目网址','Globe'],['go:note','发碎碎念','MessageCircle']].map(v=>btn(...v)).join('')}</div>`)}
  ${panel('站点概况',`<dl><dt>今日独立访客</dt><dd>${S.stats.todayVisitors} 人</dd><dt>今日浏览</dt><dd>${S.stats.today} 次</dd><dt>累计浏览</dt><dd>${S.stats.views} 次</dd><dt>待审留言</dt><dd>${S.comments.filter(c=>!c.approved).length}</dd><dt>最近备份</dt><dd>${S.stats.backups[0]?.slice(7,17)||'暂无'}</dd></dl>`,mini('reload','RefreshCw','刷新'))}</div></div>${rankings()}`
}
function postList(list,simple=false){
  return list.map(p=>`<div class="row" data-text="${e([p.title,p.category,p.tags,p.slug].join(' '))}" data-state="${state(p)}">
  <button data-act="${p.status==='trash'?'restore':'edit'}:${p.slug}" class="rowtitle">${p.cover?`<img src="${e(thumb(p.cover))}">`:i('FileText',32)}
  <span><strong>${p.pinned?'↑ ':''}${e(p.title)}</strong><small>${e(p.category)}　${e(p.publishAt.replace('T',' '))}</small></span></button>
  ${p.locked?i('KeyRound'):''}${badge(p)}<div class="tools">${p.status==='trash'?mini('restore:'+p.slug,'RotateCcw','还原到草稿')+mini('purge:'+p.slug,'Trash2','永久删除'):mini('edit:'+p.slug,'Pencil','编辑文章')+(!simple&&state(p)==='published'?mini('postLink:'+p.slug,'Link','复制阅读链接'):'')+(simple?'':mini('duplicate:'+p.slug,'Copy','复制到草稿')+mini('trash:'+p.slug,'Trash2','移到回收站'))}</div></div>`).join('')||empty('还没有文章，写下第一篇吧。')
}
function recoveryList(articleId){
  const rows=localCopies().filter(x=>(!articleId||x.id===articleId)&&x.key!==restoring?.key)
  if(!rows.length)return ''
  return panel('本机未同步的文章',rows.map(x=>`<div class="row" data-time="${x.time}"><span class="grow">${e(x.post.title||'未命名文章')}<small>${e(new Date(x.time).toLocaleString())} · 仅此浏览器</small></span>${btn('recover:'+x.key,'查看与恢复')}${mini('forget:'+x.key,'X','删除本机副本')}</div>`).join(''))
}
function localConflict(copy){
  return copy.base!==baseVersion(copy.id)||copy.version!==bufferToken(copy.id)||
    d.posts.some(p=>p.slug===copy.id&&p.status==='trash')
}
function recover(key){
  const copy=localCopies().find(item=>item.key===key)
  if(!copy)return toast('本机副本已更新，请刷新列表')
  const {post}=copy
  const stale=localConflict(copy)
  const label=stale?'服务器版本已变化。可将标题和正文恢复到新文章，原文及其发布设置保持不变。':'恢复后请先核对内容。文章密码需重新输入。'
  modal('本机副本 · '+e(post.title||'未命名文章'),`<p>${label}</p><pre class="version-text">${e(post.body)}</pre>${btn('loadLocal:'+key,stale?'恢复为新文章':'载入编辑器','FileText','primary')}`)
}
function loadLocal(key){
  const copy=localCopies().find(item=>item.key===key)
  if(!copy)return toast('本机副本已更新，请刷新列表')
  if(localConflict(copy)){
    copy.id='post-'+Date.now().toString(36)
    copy.post={slug:copy.id,title:copy.post.title,body:copy.post.body,category:'随笔',publishAt:clock(),allowComments:true,locked:!!copy.post.locked}
  }
  picker.close()
  go('edit',copy.id,'',copy)
}
function buffers(){
  return panel('未提交的暂存',S.buffers.map(b=>`<div class="row"><span class="grow">${e(b.body.title||'未命名文章')}<small>${e(b.updated.replace('T',' '))}</small></span>${btn('resume:'+b.id,'继续编辑')}${mini('discard:'+b.id,'X','丢弃暂存')}</div>`).join(''))
}
function posts(){
  const items=d.posts.filter(p=>filter?state(p)===filter:p.status!=='trash')
  return top('文章管理',write())+recoveryList()+(S.buffers.length?buffers():'')+`<section class="card">
  <div class="controls"><div class="tabs">${Object.entries({'':'全部',...statuses}).map(([k,l])=>btn('go:posts:'+k,l,'',k===filter?'chosen':'')).join('')}</div><input class="find" placeholder="搜索标题、分类或标签"></div>${postList(items)}<p id="nothing" hidden>未找到匹配内容</p></section>`
}
function imageInput(key,label,url,optional=false){
  return `<div class="imagefield"><span>${label}</span><input name="${key}" type="hidden" value="${e(url)}"><img alt="" src="${e(url)}" ${url?'':'hidden'}><div class="inline">${btn('choose:'+key,'选择图片','Images') + (optional?mini('clear:'+key,'X','移除图片'):'')}</div></div>`
}
let collision=false, versionPost, restoring, localKey, localTimer, retryTimer
const baseVersion=key=>Object.hasOwn(S.postVersions,key)?S.postVersions[key]:null
function backupLocal(){
  clearTimeout(localTimer);localTimer=null
  if(page!=='edit'||!dirty)return
  const saved=saveLocal(localKey,id,readFields(),baseVersion(id),bufferToken(id))
  $('#localState').textContent=saved?'本机已备份，服务器确认后自动移除':'本机存储不可用，请及时导出'
}
function flushLocal(){
  if(localTimer)backupLocal()
}
function retry(){
  if(page!=='edit'||!dirty||collision||restoring?.review)return
  if(!pending)return stash()
  clearTimeout(retryTimer)
  retryTimer=setTimeout(retry,15000)
}
window.addEventListener('online',retry)
window.addEventListener('pagehide',flushLocal)
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushLocal()})
const bufferToken=key=>S.buffers.find(b=>b.id===key)?.version??null
function edit(){
  collision=false
  localKey=crypto.randomUUID()
  editing=d.posts.find(p=>p.slug===id)
  const p=restoring?.post||S.buffers.find(b=>b.id===id)?.body||editing||{title:'',slug:id,category:'随笔',tags:'',cover:'',publishAt:clock(),allowComments:true,status:'draft',body:'',intro:''}
  const toolbar=[['Bold','加粗'],['Italic','斜体'],['Heading2','二级标题'],['Quote','引用'],['List','无序列表'],['ListOrdered','有序列表'],['Code','代码块'],['Link','链接'],['Image','插入图片']]
  const slider=(key,label)=>field(key,label,p[key]??50,'range','min="0" max="100"')
  return top(editing?'编辑文章':'写文章',btn('go:posts','返回列表')+btn('history','历史版本')+btn('options','发布设置','Settings')+btn('draft',editing&&state(editing)!=='draft'?'转为草稿':'保存草稿','Save')+btn('publish',editing&&state(editing)==='published'?'保存发布':'发布文章','Send','primary'))+
    `${recoveryList(id)}<div id="conflict" hidden role="alert">其他窗口已修改内容。这份修改已保存为冲突副本，可在刷新后打开历史版本恢复。${btn('sync','刷新版本')}</div>
    <div class="editor">
    <div class="modes"><div class="tabs">${btn('mode:markdown','Markdown','','chosen')}${btn('mode:rich','可视化')}${btn('togglepreview','预览','Eye')}</div>
    <div class="inline">${btn('template','模板','NotebookPen','plain')}${btn('focus','专注','PanelLeft','plain')}${btn('screen:mobile','手机','Smartphone','plain','手机预览')}${btn('screen:desktop','整页','Monitor','plain','桌面预览')}</div></div>
    <div class="workspace"><section class="card editorbody">
    <input class="titleinput" name="title" placeholder="文章标题" aria-label="文章标题" maxlength="150" value="${e(p.title)}">
    <div class="toolbar">${toolbar.map(([icon,title])=>mini('md:'+icon,icon,title)).join('')}${btn('table','表格','','plain')}${btn('task','待办','','plain')}</div>
    <textarea name="body" maxlength="300000" placeholder="用 Markdown 写下正文，可粘贴或拖放图片…" aria-label="文章正文">${e(p.body)}</textarea>
    <div id="rich" class="prose" hidden></div>
    <div class="foot"><span id="count"></span><span id="auto">${S.buffers.some(b=>b.id===id)?'已载入上次暂存':'修改后自动暂存'}</span></div>
    <small id="localState" role="status">未同步的修改会暂存在本机浏览器，请使用可信设备。</small>
    <div class="editor-actions">${btn('stash','立即暂存','','plain','立即暂存 Ctrl + S')}${btn('import','导入 Markdown','','plain')}${btn('export','导出 Markdown','','plain')}<input type="file" id="mdfile" accept=".md,.markdown,.txt" hidden></div></section>
    ${panel('实时预览','<div id="preview" class="prose"></div>','<small class="live-dot">与正文同步</small>','preview')}</div>
    <div id="options" class="options">
    ${panel('发布设置',`<div class="form">${field('publishAt','发布时间（北京时间）',p.publishAt,'datetime-local')}
    ${field('category','分类',p.category,'text','list="cats"')}<datalist id="cats">${[...new Set(d.posts.map(x=>x.category))].map(c=>`<option value="${e(c)}">`).join('')}</datalist>
    ${field('tags','标签（逗号分隔）',p.tags)}${field('series','文章系列',p.series,'text','list="series" maxlength="60" placeholder="留空不加入系列"')}<datalist id="series">${[...new Set(d.posts.map(x=>x.series).filter(Boolean))].map(c=>`<option value="${e(c)}">`).join('')}</datalist>
    ${select('repo','关联项目',p.repo,[['','不关联'],...d.projects.map(q=>[q.repo,q.name])])}
    ${field('slug','文章地址',p.slug,'text','maxlength="100"')}<small id="address"></small></div>`)}
    <div>${panel('可见性与互动',`<div class="form">${toggle('pinned','首页置顶',p.pinned)}${toggle('allowComments','允许留言（需全站开启）',p.allowComments)}
    ${toggle('locked','凭密码和链接阅读',p.locked)}
    <label id="secret" ${p.locked?'':'hidden'}>文章密码<input type="password" id="articlePass" autocomplete="new-password" maxlength="200" placeholder="${editing?.locked?'留空保持原密码':'最少 8 个字符'}">
    <small>密码文章不出现在公开列表或搜索。密码仅在保存草稿或发布时提交，自动暂存不含密码。与公开文章共用的图片仍然公开。</small></label></div>`)}
    ${panel('文章摘要',toggle('autoIntro','根据正文自动生成摘要',p.autoIntro??!p.intro)+area('intro','摘要',p.intro))}</div>
    ${panel('封面与裁剪',`<div class="form">${imageInput('cover','文章列表与详情页',p.cover,true)}
      ${select('coverRatio','正文裁剪比例',p.coverRatio||'wide',[['wide','宽幅 · 2.27 : 1'],['standard','标准 · 4 : 3'],['natural','完整图片']])}
      <div id="focal">${slider('focusX','水平焦点')}${slider('focusY','垂直焦点')}</div>
      <small>拖动焦点调整裁剪位置，原始图片不变。</small></div>`)}
    </div></div>`
}
function setMode(type){
  const reading=type==='preview'
  $('.editor').classList.toggle('reading',reading)
  for(const btn of $$('.modes .tabs button'))btn.classList.toggle('chosen',btn.dataset.act===(reading?'togglepreview':'mode:'+type))
}
async function switchMode(type){
  const box=$('textarea[name=body]'),container=$('#rich')
  if(type==='rich'&&!rich){
    if(/<\/?[a-z][^>]*>|^ {0,3}\[[^\]]+\]:/im.test(box.value))return toast('含 HTML 或引用式链接，请使用 Markdown 保留原文格式')
    const {richEditor}=await import('./editor-bundle.js')
    if(!box.isConnected)return
    rich=richEditor(container,box.value,value=>{box.value=value;changed()},files=>upload(files,true))
    container.onscroll=()=>{const v=$('#preview');v.scrollTop=container.scrollTop/Math.max(1,container.scrollHeight-container.clientHeight)*(v.scrollHeight-v.clientHeight)}
    toast('可视化编辑会规范 Markdown 格式，复杂语法建议保留源码编辑')
  }else if(type==='markdown'&&rich){
    rich.destroy();rich=null;container.replaceChildren()
  }
  container.hidden=!rich
  box.hidden=!!rich
  setMode(type)
}
function applyCover(img,p){
  img.style.objectPosition=(p.focusX??50)+'% '+(p.focusY??50)+'%'
  img.style.aspectRatio=p.coverRatio==='standard'?'4/3':p.coverRatio==='natural'?'auto':'2.27'
  img.style.maxHeight='none'
}
const templates={
  dev:['开发日志','开发手记','## 这次想解决的问题\n\n\n## 尝试了什么\n\n\n## 实现与取舍\n\n\n## 下一步\n\n- [ ] '],
  game:['游戏日记','游戏随笔','## 今天去了哪里\n\n\n## 最想留下的画面\n\n\n## 下次想去的地方\n\n'],
  note:['日常随笔','随笔','## 今天想记住的事\n\n\n## 一点感想\n\n']
}
function preview(){
  const article=readFields()
  $('#secret').hidden=!article.locked
  $('#focal').hidden=!article.cover
  applyCover($('[name=cover]+img'),article)
  const count=article.body.replace(/!\[[^\]]*]\([^)]*\)|[\s#*_\x60>]/g,'').length
  $('#count').textContent=count+' 字 · 约 '+Math.max(1,Math.ceil(count/350))+' 分钟'
  $('#address').textContent='/'+article.slug+'.html'+(editing&&editing.slug!==article.slug?' · 旧地址会自动跳转':'')
  $('textarea[name=intro]').readOnly=article.autoIntro
  $('[data-act="publish"]').innerHTML=i('Send')+(article.publishAt>clock()?'定时发布':editing&&state(editing)==='published'?'保存发布':'发布文章')
  const seq=++previewSeq
  clearTimeout(previewTimer)
  previewTimer=setTimeout(async()=>{
    try{
      const {html,intro}=await api('preview',{body:article.body})
      if(page!=='edit'||seq!==previewSeq)return
      if(article.autoIntro)$('textarea[name=intro]').value=intro
      const box=$('#preview'),offset=box.scrollTop
      box.innerHTML=articleMarkup(article,html)
      if(article.cover)applyCover($('#preview .wide'),article)
      box.scrollTop=offset
      for(const a of $$('#preview a')){a.target='_blank';a.rel='noopener noreferrer'}
    }catch(err){toast(err.message)}
  },220)
}
function articleMarkup(article,html){
  return `<small>${e(article.category)}　${e(article.publishAt.replace('T',' '))}</small>
    <h1>${e(article.title||'未命名文章')}</h1>${article.cover?`<img class="wide" src="${e(article.cover)}" alt="">`:''}<div class="article-body">${html}</div>`
}
function modal(title,html){
  document.body.append($('#toast'))
  picker.innerHTML=top(title,mini('close','X','关闭'))+html
  picker.dataset.key=''
  if(!picker.open)picker.showModal()
}
async function screen(mode){
  const {html}=await api('page-preview',{id,article:readFields()})
  modal(mode==='mobile'?'手机预览':'桌面预览',`<iframe sandbox="allow-same-origin" title="文章预览" class="screen screen-${mode}"></iframe>`)
  $('#picker iframe').srcdoc=html.replace(/<script\b[^>]*><\/script>/g,'').replace('<input autofocus ','<input ').replace('<body ','<body inert ')
}
function autosave(){
  if(restoring)restoring.review=false
  clearTimeout(bufferTimer);clearTimeout(retryTimer);preview()
  clearTimeout(localTimer)
  localTimer=setTimeout(backupLocal,150)
  if(collision)return
  $('#auto').textContent='正在暂存…'
  bufferTimer=setTimeout(stash,800)
}
function stash(){
  if(restoring)restoring.review=false
  clearTimeout(bufferTimer)
  clearTimeout(retryTimer)
  backupLocal()
  const current=id,post=readFields(),rev=S.rev,base=baseVersion(id),key=localKey
  const source=restoring
  queue=queue.then(async()=>{
    if(collision||key!==localKey)return
    const {version}=await api('buffer',{id:current,post,rev,base,version:bufferToken(current)})
    S.buffers=[{id:current,body:post,updated:clock(),version},...S.buffers.filter(b=>b.id!==current)]
    if(page==='edit'&&id===current&&key===localKey){
      const latest=readFields()
      if(latest.autoIntro)post.intro=latest.intro
      dirty=JSON.stringify(post)!==JSON.stringify(latest)
      if(source){removeLocal(source.key,source.time);restoring=null}
      if(dirty)backupLocal()
      else{removeLocal(key);$('#localState').textContent=''}
      $('#auto').textContent=dirty?'正在暂存…':'已暂存 · '+clock().slice(11)
    }
  }).catch(err=>{
    if(page!=='edit'||id!==current||key!==localKey)return
    if(err.conflict){
      collision=true
      $('#conflict').hidden=false
      $('#conflict').dataset.slug=err.slug
      $('.editor').inert=true
      $('#auto').textContent='已保留冲突副本'
      dirty=false
      // Capture edits made while the failed request was in flight.
      const last=readFields()
      if(last.autoIntro)post.intro=last.intro
      if(JSON.stringify(last)!==JSON.stringify(post)){
        dirty=true
        return api('checkpoint',{id:err.slug,post:last}).then(()=>{dirty=false}).catch(error=>toast(error.message))
      }
    }else{
      const again=dirty&&(!err.status||err.status>=500)
      $('#auto').textContent=again?'暂存失败，联网后自动重试':'暂存失败，请重试或导出'
      if(again){clearTimeout(retryTimer);retryTimer=setTimeout(retry,15000)}
      else toast(err.message)
    }
  })
  return queue
}
async function historyList(){
  const versions=await api('history?slug='+id)
  modal('历史版本',`<p>最多保留最近 30 份。恢复只会写入暂存，发布前不会改变前台。</p>`+
    (versions.map(v=>`<div class="row"><span class="grow">${e(v.title||'未命名文章')}<small>${e(v.created.replace('T',' '))} · ${e(v.kind)}</small></span>${btn('version:'+v.id,'查看版本')}</div>`).join('')||empty('暂无历史版本')))
}
async function restoreVersion(){
  await queue
  if(collision)return toast('请先刷新版本')
  await api('checkpoint',{id,post:readFields()})
  await switchMode('markdown')
  for(const field of $$('main [name]')){
    if(['slug','cover','locked'].includes(field.name))continue
    if(field.type==='checkbox')field.checked=field.name==='autoIntro'?(versionPost.autoIntro??!versionPost.intro):!!versionPost[field.name]
    else field.value=versionPost[field.name]??(field.name==='coverRatio'?'wide':'')
  }
  picker.close()
  setImage('cover',versionPost.cover||'')
  await stash()
  if(!dirty&&!collision)toast('已恢复到暂存，文章地址保持不变')
}
function tags(){
  const list=tag=>[...new Set(d.posts.flatMap(p=>tag?p.tags.split(/[,，]/).map(t=>t.trim()).filter(Boolean):[p.category]))].map(t=>{
    const count=d.posts.filter(p=>tag?p.tags.split(/[,，]/).map(x=>x.trim()).includes(t):p.category===t).length
    return `<div class="row"><strong class="grow">${e(t)}</strong><small>${count} 篇</small>${mini('rename:'+Number(tag)+':'+encodeURIComponent(t),'Pencil','批量改名')}${mini('untag:'+Number(tag)+':'+encodeURIComponent(t),'Trash2','移除')}</div>`
  }).join('')||empty()
  return top('分类与标签')+'<p class="sub">在文章编辑器中输入新分类或标签即可创建。批量修改也会应用于服务器暂存、草稿及回收站。</p><div class="twocol">'+panel('分类',list(false))+panel('标签',list(true))+'</div>'
}
function notes(){
  const rows=[...d.notes].sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.publishAt.localeCompare(a.publishAt))
  return top('碎碎念',btn('go:note','写碎碎念','PenLine','primary'))+
    panel('动态列表',rows.map(n=>`<div class="row">
      <button class="rowtitle" data-act="note:${n.id}">${n.images.length?`<img alt="" src="${e(thumb(n.images[0]))}">`:''}<span>${n.pinned?'【置顶】':''}${e(n.body.slice(0,90))}<small>${n.publishAt.replace('T',' ')} · ${n.mood?e(n.mood)+' · ':''}${n.images.length?n.images.length+' 张图 · ':''}${n.hidden?'仅自己可见':n.publishAt>clock()?'定时发布':s.showNotes?'已公开':'栏目已关闭'}</small></span></button>
      ${btn('pinnote:'+n.id,n.pinned?'取消置顶':'置顶','','plain')}
      ${btn('note:'+n.id,'编辑')}${mini('delnote:'+n.id,'Trash2','删除碎碎念')}</div>`).join('')||empty('还没有碎碎念。写一条近况，或记录一次项目更新。'),btn('go:style','首页显示设置','Settings','plain'))
}
function noteSelection(){
  return $$('#noteImages [data-src]').map(item=>item.dataset.src)
}
function noteImages(urls){
  return `<div class="cardhead"><strong>配图 · ${urls.length} / 9</strong>${btn('choose:images','选择或上传','Images')}</div>
    <div class="note-grid">${urls.map((url,k)=>`<div data-src="${e(url)}">
      <img src="${e(thumb(url))}" alt="配图 ${k+1}">
      <div>${k?mini('moveimage:'+k+':-1','ArrowUp','前移'):''}${k+1<urls.length?mini('moveimage:'+k+':1','ArrowDown','后移'):''}${mini('removeimage:'+k,'X','移除配图')}</div>
    </div>`).join('')}</div><small>可直接将图片粘贴或拖入正文，按排列顺序展示。</small>`
}
function syncSelection(urls){
  $('#noteImages').innerHTML=noteImages(urls)
  if(picker.open&&picker.dataset.key==='images'){
    $('#pickedCount').textContent='已选 '+urls.length+' / 9'
    for(const button of $$('.thumb',picker)){
      const index=urls.indexOf(button.dataset.act.slice('pick:'.length))
      button.setAttribute('aria-pressed',String(index>=0))
      button.dataset.order=index+1
    }
  }
}
function note(){
  const n=d.notes.find(n=>n.id===id)||{publishAt:clock(),images:[],allowComments:true}
  const moods=['😊 开心','🌿 放松','✨ 期待','🥰 幸福','☁️ 发呆','🎮 游戏中','🐟 摸鱼','😴 困了','😔 低落','😤 烦躁']
  return top(id?'编辑碎碎念':'写碎碎念',btn('go:notes','返回')+btn('save','保存动态','Save','primary'))+
    `<div class="twocol">${panel('此刻想说',`<div class="form"><label>正文（纯文本，最多 1500 字）<textarea name="body" rows="6" maxlength="1500" placeholder="分享这一刻…">${e(n.body)}</textarea></label><div id="noteImages">${noteImages(n.images)}</div></div>`)}
    ${panel('发布设置',`<div class="form">${field('publishAt','发布时间（北京时间）',n.publishAt,'datetime-local')}
    <div class="mood-picker" role="group" aria-label="此刻心情">
      <div class="inline"><strong class="grow">此刻心情</strong>${btn('mood','清空','','plain')}</div>
      <div class="mood-tags">${moods.map(m=>`<button type="button" data-act="mood" data-mood="${m}" aria-pressed="${n.mood===m}">${m}</button>`).join('')}</div>
      <input name="mood" aria-label="心情标签" value="${e(n.mood)}" maxlength="20" placeholder="也可以自定义心情，留空不显示">
    </div>
    ${select('repo','关联项目',n.repo,[['','不关联'],...d.projects.map(p=>[p.repo,p.name])])}
    ${toggle('pinned','置顶这条碎碎念',n.pinned)}<small>首页优先展示最新发布的公开置顶帖。最近动态仍按时间排列。</small>
    ${toggle('allowComments','允许评论',n.allowComments)}
    <small>${s.noteComments?'评论审核后公开，关闭后隐藏本帖已有评论。':'碎碎念评论已在站点资料中关闭。'}</small>
    ${toggle('hidden','仅自己可见',n.hidden)}<small>${s.showNotes?'公开后会出现在碎碎念页，最新内容可同步至首页动态。':'碎碎念栏目已关闭，在外观设置开启后才会显示。'}</small></div>`)}</div>`
}
function comments(){
  const names=new Map(d.notes.map(n=>['@note:'+n.id,'碎碎念 · '+n.body.slice(0,40)]))
  const blocks=S.commentBlocks||[]
  const blocked=new Set(blocks.map(b=>b.ip))
  const bans=blocks.length?panel('暂时禁止留言的 IP',blocks.map(b=>`<div class="row">
    <div class="grow"><code>${e(b.ip||'原留言已删除')}</code><small>解除时间　${e(new Date(b.until).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}))}（北京时间）</small></div>
    ${btn('unblock:'+b.id,'解除限制')}</div>`).join('')):''
  const list=S.comments.map(c=>`<div class="commentrow" data-ip="${e(c.ip)}">
    <strong>${e(c.author)} · ${c.approved?'已公开':'待审核'}</strong>
    <small>${e(c.created.replace('T',' '))} · ${c.slug==='@guestbook'?'独立留言板':e(names.get(c.slug)||c.slug)}</small>
    <div class="origin"><span>来源 IP</span> ${c.ip?`<code>${e(c.ip)}</code>${mini('copyip:'+c.id,'Copy','复制 IP')}
      ${blocked.has(c.ip)?'<span>已限制</span>':btn('block:'+c.id,'限制 24 小时','','plain')}`:'旧留言未记录'}</div>
    <p>${e(c.body)}</p><details><summary>${c.reply?'编辑站长回复':'回复留言'}</summary>
    <textarea aria-label="站长回复" rows="3" maxlength="1000" placeholder="回复随原留言一起公开，清空后保存可撤回回复">${e(c.reply)}</textarea>${btn('reply:'+c.id,'保存回复')}</details>
    ${btn('mod:'+c.id+':'+(c.approved?'hide':'approve'),c.approved?'撤回':'通过','Check')}
    ${mini('mod:'+c.id+':delete','Trash2','删除')}</div>`).join('')
  const status='留言板'+(s.guestbook?'已开启':'已关闭')+' · 文章留言'+(s.comments?'已开启':'已关闭')+' · 碎碎念评论'+(s.showNotes&&s.noteComments?'已开启':'已关闭')
  return top('留言管理',btn('reload','刷新','RefreshCw'))+bans+panel(status,
    (list?'<input type="search" id="ipFilter" aria-label="按 IP 筛选" placeholder="输入 IP 地址筛选留言"><small id="noIP" hidden>没有匹配的留言</small>'+list:empty('暂无留言')),
    btn('go:profile','防刷与留言设置','Settings','plain'))
}
function projects(){
  if(filter==='urls')return projectUrls()
  return top('项目管理',btn('go:projects:urls','批量设置网址','Globe')+btn('addproject','添加项目','Plus','primary'))+
    panel('全部项目 · '+d.projects.length,d.projects.map((p,n)=>`<div class="row">
    <span class="num">${n+1}</span><div class="grow"><strong>${e(p.name)}</strong>
    <small>${e(p.group)} · ${p.hidden?'已隐藏':p.featured?'首页精选':'仅项目页'}</small>
    <a class="address" href="${e(p.url||p.source)}" target="_blank" rel="noopener noreferrer">${i('ArrowUpRight',14)}${p.url?e(p.url):'使用源码地址'}</a></div>
    <div class="tools">${mini('move:'+n+':-1','ArrowUp','上移')+mini('move:'+n+':1','ArrowDown','下移')+mini('hide:'+n,p.hidden?'EyeOff':'Eye',p.hidden?'显示':'隐藏')+mini('project:'+n,'Pencil','编辑')+mini('delproject:'+n,'Trash2','删除')}</div></div>`).join('')||empty())
}
function projectUrls(){
  const rows=d.projects.map((p,n)=>`<div class="url-row">
    <label for="website-${n}">${e(p.name)}<small>${e(p.group)}${p.hidden?' · 已隐藏':''}</small></label>
    <div class="url-edit"><input id="website-${n}" name="website-${n}" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="1500"
      value="${e(p.url)}" placeholder="${p.source?'留空使用源码地址':'请输入项目网址'}" aria-describedby="hint-${n}">
      <small id="hint-${n}"></small></div>
    <a class="try-url" target="_blank" rel="noopener noreferrer" aria-label="试开${e(p.name)}">${i('ExternalLink',16)}试开</a></div>`)
  return top('项目网址',btn('go:projects','返回项目管理','ArrowRight','reverse'))+
    `<section class="card websites"><p>填写后，首页、项目页、相关文章和搜索结果都会打开你的网址。项目页的「源码」仍指向原仓库。</p>
    <small>可直接输入域名，自动补全 https://。也支持完整网址或以 / 开头的站内路径。保存前可点击「试开」检查。</small>
    ${rows.join('')||empty('还没有项目，请先在项目管理中添加。')}</section>
    ${rows.length?`<div class="url-actions"><span id="url-count" aria-live="polite"></span>${btn('save','保存网址','Save','primary')}</div>`:''}`
}
function website(value){
  const raw=value.trim()
  if(!raw)return ''
  if(/[\s\\<>"\x00-\x1f]/.test(raw)||raw.length>1500)throw Error('请检查网址中的空格、特殊字符或长度')
  if(/^\/(?!\/)/.test(raw))return raw
  const qualified=/^https?:\/\/[^/]/i.test(raw)
  if(!qualified&&!/^[^/:?#]+\.[^/:?#]+(:\d+)?([/?#]|$)/.test(raw))throw Error('请输入域名、HTTP(S) 网址或站内路径')
  const url=new URL(qualified?raw:'https://'+raw)
  if(url.username||url.password||url.href.length>1500)throw Error('请使用不含登录信息的有效网址')
  return qualified?raw:'https://'+raw
}
function checkWebsites(){
  let invalid=null,filled=0,modified=0
  const urls=$$('.url-row').map((row,n)=>{
    const p=d.projects[n],box=$('input',row),hint=$('.url-edit small',row),open=$('a',row)
    try{
      const url=website(box.value)
      if(!url&&!p.source)throw Error('此项目没有源码地址，请填写网址')
      if(url)filled++
      if(url!==(p.url||''))modified++
      box.removeAttribute('aria-invalid')
      hint.textContent=url?'访问 '+url:'源码 '+p.source
      open.href=url||p.source
      open.hidden=false
      return url
    }catch(err){
      invalid??=box
      box.setAttribute('aria-invalid','true')
      hint.textContent=err instanceof TypeError?'网址格式不正确':err.message
      open.removeAttribute('href')
      open.hidden=true
    }
  })
  const count=$('#url-count')
  if(count)count.textContent=invalid?'请检查标红的网址':`已填 ${filled} / ${urls.length} 个网址${modified?' · '+modified+' 处更改':''}`
  return {urls,invalid}
}
function project(){
  const p=d.projects[id]||{icon:'globe',color:'blue',featured:true}
  return top(p.repo?'编辑项目':'新增项目',btn('go:projects','取消')+save())+panel('项目信息',`<div class="form two">
  ${field('name','项目名称',p.name)}${field('repo','唯一标识（用于关联文章）',p.repo)}${field('group','项目分组',p.group)}${field('summary','首页简述',p.summary)}${field('shortLabel','手机快捷入口文字（留空自动填写）',p.shortLabel,'text','maxlength="12"')}
  ${field('url','项目网址（优先打开）',p.url,'text','inputmode="url" placeholder="填写自己的域名或网址"')}${field('source','源码地址（两种地址至少填写一个）',p.source)}
  ${select('icon','图标',p.icon,[['chat','聊天'],['photo','图库'],['play','播放'],['bot','机器人'],['globe','地球'],['cloud','云'],['panel','面板'],['box','模型']])}
  ${select('color','图标颜色',p.color,[['blue','蓝'],['green','绿'],['purple','紫'],['orange','橙'],['cyan','青']])}
  ${toggle('featured','加入首页精选',p.featured)}${toggle('hidden','全站隐藏项目',p.hidden)}</div><br>${area('description','项目介绍',p.description)}`)
}
function profile(){
  return top('站点资料',save())+`<div class="twocol"><div>${panel('基本信息',`<div class="form">${field('site','站点名称',s.site)}${field('name','作者署名',s.name)}${field('tagline','首页寄语',s.tagline)}${field('github','GitHub 用户名',s.github)}${field('footer','页脚文字（留空自动生成年份）',s.footer)}</div>`)}</div><div>
  ${panel('最近在做什么',`<div class="form">${toggle('showNow','展示个人近况',s.showNow)}
    <small>留空的项目会隐藏。手机首页显示第一项，点击可查看全部。</small>
    ${Object.entries(fieldsNow).map(([key,label])=>field(key,label,s[key],'text','maxlength="70"')).join('')}</div>`)}
  ${panel('留言防刷',`<div class="form">
    <small>碎碎念评论、独立留言板和文章留言共享限制。每条留言会在数据库中保留来源 IP，仅供后台管理。永久删除留言时一并删除该记录。</small>
    ${field('commentGap','最短间隔（5–300 秒）',s.commentGap,'number','min="5" max="300"')}
    ${field('commentTenMinutes','每 10 分钟上限（1–30 条）',s.commentTenMinutes,'number','min="1" max="30"')}
    ${field('commentDay','每 24 小时上限（1–200 条）',s.commentDay,'number','min="1" max="200"')}
    <small>按 IPv4 地址或 IPv6 /64 网段计数。同一来源 10 分钟内不可重复提交相同内容。全站另有总量限制。</small></div>`)}
  ${panel('公告与互动',`<div class="form">${area('announcement','首页公告（留空隐藏）',s.announcement,2)}${toggle('noteComments','碎碎念评论，审核后公开',s.noteComments)}${toggle('comments','文章留言，审核后公开',s.comments)}${toggle('guestbook','独立留言板，审核后公开',s.guestbook)}${toggle('stats','统计页面浏览和项目入口点击次数',s.stats)}</div>`)}
  ${panel('关于页',area('about','支持 Markdown，{{site}} 自动替换为站点名称',s.about,9))}</div></div>`
}
function style(){
  const num=(k,l,min,max)=>field(k,l+' ('+min+'–'+max+')',s[k],'number',`min="${min}" max="${max}"`)
  return top('外观设置',save())+`<div class="twocol"><div>${panel('品牌与主图',`<div class="form">${imageInput('logo','站点图标',s.logo)}${imageInput('banner','首页插画',s.banner)}
  <div class="form two">${field('accent','主题色',s.accent,'color')}${field('heroColor','主图文字色',s.heroColor,'color')}
  ${select('theme','访客默认主题',s.theme,[['light','浅色'],['dark','深色'],['auto','跟随系统']])}
  ${select('font','主图字体',s.font,[['kai','楷体'],['serif','衬线'],['sans','无衬线']])}
  ${num('heroHeight','桌面高度 vw',18,45)}${num('position','手机焦点 %',0,100)}${num('shade','压暗程度 %',0,90)}${num('radius','图片圆角 px',0,32)}</div></div>`)}
  ${panel('最近留言',`<div class="form">
    ${toggle('showRecentComments','首页展示最近留言',s.showRecentComments)}
    ${select('recentCommentPosition','展示位置',s.recentCommentPosition,[['updates','文章和项目下方（整行）'],['album','冒险相册下方（侧栏）']])}
    ${num('recentCommentLimit','首页留言条数',1,10)}
    ${select('recentCommentSource','留言来源',s.recentCommentSource,[['all','全部公开留言'],['guestbook','仅独立留言板'],['posts','仅文章评论'],['notes','仅碎碎念评论']])}
    ${toggle('showCommentAvatar','昵称头像',s.showCommentAvatar)}
    ${toggle('showCommentReply','站长回复',s.showCommentReply)}
    ${toggle('showCommentSource','来源名称',s.showCommentSource)}
    <small>仅展示审核通过的公开留言。相册关闭时，留言移至页面下方。这里的设置不影响顶栏留言板入口和原文。</small>
  </div>`)}</div><div>
  ${panel('首页布局',`<div class="form two">${field('postTitle','文章栏目标题',s.postTitle)}${field('projectTitle','项目栏目标题',s.projectTitle)}${num('limit','文章数量',1,30)}${num('featured','精选项目数量',1,30)}${num('width','内容宽度 px',940,1450)}</div>`)}
  ${panel('首页动态与相册',`<div class="form">${toggle('showNotes','公开碎碎念栏目',s.showNotes)}${toggle('showUpdates','首页展示最新碎碎念和最近动态',s.showUpdates)}
    ${num('updateLimit','动态条数',1,10)}${toggle('showPhotos','显示 Roco World 公开相册',s.showPhotos)}
    ${select('photoOrder','照片顺序',s.photoOrder,[['random','随机展示'],['latest','按图库返回顺序']])}
    ${toggle('photoThumbs','显示四张缩略图',s.photoThumbs)}${toggle('photoAutoplay','自动播放',s.photoAutoplay)}
    ${num('photoInterval','轮播间隔，秒',4,60)}<small>主图可放大，点照片标题前往图库。关闭相册后不再请求图库。</small></div>`)}
  ${panel('手机与阅读',`<div class="form">${select('mobileFeed','手机文章卡片',s.mobileFeed,[['compact','紧凑 · 左图右文'],['reading','阅读 · 大图在上']])}
    ${num('mobileLimit','手机首页先展示几篇',1,10)}${toggle('showBackTop','纸飞机返回顶部',s.showBackTop)}</div>`)}
  ${panel('显示选项',`<div class="form">${Object.entries({showHero:'首页主图',showPlane:'纸飞机装饰',showShortcuts:'主图快捷入口',showCategories:'首页文章分类',showProjects:'精选项目栏',showGithub:'GitHub 链接',showSearch:'站内搜索',showTheme:'明暗模式切换',showDate:'文章和动态日期',showTime:'预计阅读时间'}).map(([k,l])=>toggle(k,l,s[k]??true)).join('')}</div>`)}</div></div>`
}
const linkrow=(l={})=>`<div class="linkrow"><input aria-label="名称" placeholder="名称" value="${e(l.name)}"><input aria-label="地址" placeholder="https:// 或 /路径" value="${e(l.url)}">${mini('up','ArrowUp','上移')}${mini('down','ArrowDown','下移')}${mini('remove','Trash2','移除')}</div>`
function links(){
  return top('导航与友链',save())+['nav','friends'].map(k=>panel(k==='nav'?'顶部导航':'关于页 · 友情链接',`<div id="${k}">${s[k].map(linkrow).join('')}</div>`,btn('addlink:'+k,'添加链接','Plus','plain'))).join('')
}
const builtin=['seaside.webp','music.webp','gallery.webp','cinema.webp','apple.svg'].map((name,n)=>({name:['海边','一起听','小洛克','影院','苹果'][n],src:'/assets/'+name}))
function gallery(selecting=false){
  return `<label class="drop">${i('CloudUpload',25)}点击或拖入图片 · 支持多选 <small>PNG、JPEG、WebP、GIF，每张最多 12 MB</small><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden></label>
  <div class="upload-settings">${toggle('keepFile','本次保留原文件',s.keepOriginal)}<small>缩略图和阅读图会去掉 GPS 等元数据。原文件可能带有位置，仅供管理员下载。上传后默认私有，公开内容引用时可见。</small></div>
  <div class="gallery">${galleryItems(selecting)}</div>`
}
function galleryItems(selecting){
  return [...S.media,...builtin].map(m=>{
    const url=m.src||'/media/'+m.id
    const status=!m.id?'内置':!m.refs.length?'未引用':m.public?'公开':'私有'
    return `<div><button class="thumb" data-act="${selecting?'pick':'view'}:${url}"><img src="${thumb(url)}" alt="${e(m.name)}" loading="lazy">
      <span class="badge ${m.public?'published':m.id&&!m.refs.length?'draft':''}">${status}</span></button>
    <div class="inline"><div class="grow" title="${e(m.name)}">${e(m.name)}<small>${m.id?size(m.size)+' · '+m.refs.length+' 处引用':'站点插画'}</small></div>${selecting?mini('pick:'+url,'Check','使用'):mini('copy:'+url,'Copy','复制地址')+(m.id&&!m.refs.length?mini('delimage:'+m.id,'Trash2','预览并删除'):'')}</div></div>`
  }).join('')
}
function media(){
  const unused=S.media.filter(m=>!m.refs.length)
  return top('图片库',btn('cleanup','清理未引用图片','Trash2')+btn('go:system','上传设置','Settings'))+
   `<p class="sub">上传 ${S.media.length} 张 · 占用 ${size(S.media.reduce((n,m)=>n+m.size,0))} · ${unused.length} 张未引用　点击图片查看尺寸与引用位置</p>`+gallery()
}
function imageInfo(url){
  const m=S.media.find(o=>'/media/'+o.id===url)
  if(!m)return modal('内置插画',`<img class="media-view" alt="" src="${url}">`)
  modal('图片详情',`<div class="twocol"><img class="media-view" src="${url}" alt="${e(m.name)}"><div>
   <h2>${e(m.name)}</h2><p>${m.public?'公开可见':'私有'} · ${m.width?m.width+' × '+m.height:'旧版图片'}</p>
   <dl><dt>缩略图</dt><dd>${size(m.thumbSize)}</dd><dt>阅读图</dt><dd>${size(m.readingSize)}</dd><dt>原文件</dt><dd>${m.originalSize?size(m.originalSize):'未保留'}</dd></dl>
   ${m.originalSize?`<a class="source-download" href="${url}?variant=original" download>${i('Download')} 下载原文件（可能包含位置）</a>`:''}
   <h3>引用位置</h3>${m.refs.length?m.refs.map(label=>`<p>${e(label)}</p>`).join(''):'<small>尚无站内引用</small>'}
   <div class="inline">${btn('copy:'+url,'复制地址','Copy')}${!m.refs.length?btn('delimage:'+m.id,'预览并删除','Trash2'):''}</div></div></div>`)
}
async function cleanup(key){
  const {rows,token}=await api('cleanup-preview',{id:key})
  cleanupToken=token
  if(!rows.length)return modal('清理预览',empty('没有未引用的图片'))
  modal('清理预览',`<p>共 ${rows.length} 张，最多可释放 ${size(rows.reduce((sum,m)=>sum+m.size,0))} 的图片数据。已排除文章、草稿、暂存、回收站、历史版本、碎碎念和站点设置引用的图片。</p>
    <p>未保存的编辑和站外使用无法检测。请核对后勾选，确认后将永久删除所有尺寸。</p>
    <div class="clean-list">${rows.map(m=>`<label><input type="checkbox" value="${m.id}" ${key?'checked':''}><img alt="" src="/media/${m.id}?variant=thumb" loading="lazy"><span>${e(m.name)}<small>${size(m.size)}</small></span></label>`).join('')}</div>
    <div class="inline">${btn('selectAll','全选 / 取消全选')}${btn('close','取消')}${btn('confirmCleanup','删除所选图片','Trash2','danger')}</div>`)
}
function system(){
  return top('数据与安全',btn('reload','刷新','RefreshCw'))+`<div class="twocol"><div>${panel('数据备份',`<div class="form">${toggle('backup','每日自动备份，保留最近 7 天',s.backup)}
    <small>备份包含文章、图片、设置、留言、来源 IP 及密码哈希，请妥善保管。手动下载同时更新当天备份。恢复方法见说明文件。</small>
    <div class="inline">${btn('save','保存设置','Save')}${btn('backup','下载备份','Download','primary')}</div></div>`)}
    ${panel('图片上传',`<div class="form">${toggle('keepOriginal','默认保留原文件',s.keepOriginal)}<small>默认关闭。保留的原文件可能包含 GPS 和其他元数据，仅管理员可下载。缩略图及阅读图均移除这些信息。</small>${btn('save','保存设置','Save')}</div>`)}
    ${panel('本机备份记录',S.stats.backups.map(x=>`<p>${e(x)}</p>`).join('')||empty('还没有备份'))}</div><div>
    ${panel('修改管理密码',`<form id="pass" class="form">${field('current','原密码','','password','autocomplete="current-password" required')}${field('password','新密码（至少 12 个字符）','','password','autocomplete="new-password" required minlength="12"')}${field('again','确认新密码','','password','autocomplete="new-password" required')}<button class="primary">更新密码并退出所有会话</button></form>`)}
    ${panel('系统状态',`<dl><dt>运行环境</dt><dd>Node.js ${e(S.stats.version)}</dd><dt>数据库与日志</dt><dd>${size(S.stats.bytes)}</dd><dt>上传图片</dt><dd>${S.media.length} 张</dd><dt>时区</dt><dd>北京时间</dd></dl>`)}</div></div>`
}
function readFields(){
  return Object.fromEntries($$('main [name]').filter(el=>!el.closest('#rich,#preview')).map(el=>[el.name,el.type==='checkbox'?el.checked:['number','range'].includes(el.type)?Number(el.value):el.value]))
}
function bulkCommit(next,route,change){
  for(const post of next.posts)applyChange(post,change)
  if(change.field==='repo')for(const note of next.notes)applyChange(note,change)
  return commit(next,route,{change})
}
async function commit(next=d,route=page,extra={}){
  clearTimeout(bufferTimer)
  await queue
  if(page==='edit'&&collision)return toast('请刷新后处理冲突副本')
  if(extra.buffer)extra.version=bufferToken(extra.buffer)
  const editor=$('.editor')
  if(editor)editor.inert=true
  try{assign(await api('save',{data:extra.article?undefined:next,rev:S.rev,...extra}))}
  finally{if(editor)editor.inert=false}
  dirty=false;go(route);toast('已保存，前台已同步')
}
async function submit(action){
  const v=readFields()
  if(page==='edit'){
    if(!v.title.trim())return toast('请填写文章标题')
    const pass=$('#articlePass').value
    if(v.locked&&(!editing?.locked||pass)&&pass.length<8)return toast('请设置不少于 8 个字符的文章密码')
    if(!v.locked&&editing?.locked&&action==='publish'&&!confirm('取消密码后文章和关联图片可公开访问，确认继续？'))return
    const exists=editing&&state(editing)==='published'
    if(exists&&(action==='draft'||v.publishAt>clock())&&!confirm('这会让当前文章暂时从网站下线，确定继续？'))return
    if(collision)return toast('请先刷新并查看历史版本')
    if(!/^[a-z0-9][a-z0-9-]{0,99}$/.test(v.slug))return toast('地址仅支持小写字母、数字和短横线，首字符不可为短横线')
    if(!v.body.trim()&&action==='publish')return toast('请先填写文章正文')
    if(exists&&v.slug!==id&&!confirm('发布后旧地址将永久跳转到新地址。确认修改？'))return
    if(dirty){await stash();if(dirty||collision)return}
    const current=readFields()
    if(Object.keys(v).some(key=>!(key==='intro'&&v.autoIntro)&&v[key]!==current[key]))return toast('内容刚刚发生变化，请确认后再保存')
    v.status=action==='draft'?'draft':v.publishAt>clock()?'scheduled':'published'
    return commit(null,'posts',{article:v,id,base:baseVersion(id),buffer:id,access:v.locked&&pass?{slug:v.slug,pass}:undefined})
  }
  const next=structuredClone(d)
  if(page==='projects'&&filter==='urls'){
    const {urls,invalid}=checkWebsites()
    if(invalid){invalid.focus();return toast('请先修正网址')}
    next.projects.forEach((p,n)=>p.url=urls[n])
    return commit(next,'projects')
  }
  if(page==='note'){
    if($('#noteImages').ariaBusy==='true')return toast('请等待配图上传完成')
    v.images=noteSelection()
    v.mood=v.mood.trim()
    if(!v.body.trim()||v.body.length>1500)return toast('请输入 1 到 1500 字的动态')
    if(id)Object.assign(next.notes.find(n=>n.id===id),v)
    else next.notes.unshift({...v,id:crypto.randomUUID()})
    return commit(next,'notes')
  }
  if(page==='project'){
    try{v.url=website(v.url)}catch(err){$('input[name=url]').focus();return toast(err instanceof TypeError?'网址格式不正确':err.message)}
    v.source=v.source.trim()
    if(id==='')next.projects.push(v)
    else{
      const old=d.projects[id].repo
      next.projects[id]=v
      if(old!==v.repo)return bulkCommit(next,'projects',{field:'repo',from:old,to:v.repo})
    }
    return commit(next,'projects')
  }
  if(page==='links'){
    for(const key of ['friends','nav'])next.settings[key]=$$('#'+key+' .linkrow').map(row=>({name:row.children[0].value.trim(),url:row.children[1].value.trim()}))
  }else if(page==='system')Object.assign(next.settings,{backup:v.backup,keepOriginal:v.keepOriginal})
  else{
    if(page==='profile'&&Object.keys(fieldsNow).some(key=>v[key]!==s[key]))v.nowUpdated=clock().slice(0,10)
    Object.assign(next.settings,v)
  }
  return commit(next)
}
function changed(){dirty=true;if(page==='edit')autosave()}
function insert(text,wrap='',fallback=''){
  const box=$('textarea[name=body]'),start=box.selectionStart,end=box.selectionEnd
  const selected=box.value.slice(start,end)||fallback
  box.setRangeText(text+selected+wrap,start,end,'end')
  if(!wrap&&!fallback)box.setRangeText('',box.selectionEnd-selected.length,box.selectionEnd,'end')
  else box.setSelectionRange(start+text.length,start+text.length+selected.length)
  box.focus();changed()
}
function choose(key){
  document.body.append($('#toast'))
  picker.dataset.key=key
  picker.innerHTML=top('选择图片',key==='images'?'<span id="pickedCount" role="status"></span>'+btn('close','完成','Check','primary'):mini('close','X','关闭'))+gallery(true)
  if(!picker.open)picker.showModal()
  if(key==='images')syncSelection(noteSelection())
}
function setImage(key,url){
  if(key==='body')rich?rich.image(url):insert('![图片]('+url+')')
  else{
    const field=$('main [name="'+key+'"]'),img=field.nextElementSibling
    field.value=url;img.hidden=!url
    if(url)img.src=url;else img.removeAttribute('src')
    changed()
  }
}
async function upload(files,inline=false){
  if(!files.length)return
  const target=page,record=id,urls=[]
  const noteBox=page==='note'&&$('#noteImages')
  if(noteBox){
    if(noteBox.ariaBusy==='true')return toast('正在上传配图')
    if(files.length+noteSelection().length>9)return toast('最多 9 张配图，请减少选择数量')
    noteBox.ariaBusy='true'
  }
  const keep=(picker.open?$('#picker [name=keepFile]'):$('main [name=keepFile]'))?.checked??s.keepOriginal
  try{
    for(const file of files){
      if(file.size>12*1024*1024)throw Error('单张图片不能超过 12 MB')
      toast('正在上传 '+file.name)
      const r=await fetch('/api/upload?keep='+Number(keep)+'&name='+encodeURIComponent(file.name),{method:'POST',headers:{'X-Ringo':'1'},body:file})
      const m=await r.json();if(!r.ok)throw Error(m.error)
      S.media.unshift(m);urls.push('/media/'+m.id)
    }
    toast('已上传 '+urls.length+' 张图片')
  }catch(err){toast(err.message)}
  if(noteBox){
    noteBox.ariaBusy='false'
    if(!noteBox.isConnected||!urls.length)return
    if(picker.open&&picker.dataset.key==='images'){
      $('.gallery',picker).innerHTML=galleryItems(true)
    }
    syncSelection([...noteSelection(),...urls])
    return changed()
  }
  if(target!==page||id!==record)return
  if(inline&&urls.length){
    if(rich)urls.forEach(url=>rich.image(url))
    else insert(urls.map(url=>'![图片]('+url+')').join('\n'))
  }
  else if(picker.open)choose(picker.dataset.key)
  else if(page==='media')$('main').innerHTML=media()
}
async function act(el){
  const [a,k,x]=el.dataset.act.split(':')
  if(a==='mood'){
    const input=$('main [name=mood]')
    input.value=el.getAttribute('aria-pressed')==='true'?'':el.dataset.mood||''
    input.dispatchEvent(new Event('input',{bubbles:true}))
    return
  }
  const next=page==='edit'?null:structuredClone(d)
  const p=next?.posts.find(o=>o.slug===k)
  switch(a){
    case 'menu':app.classList.toggle('open');return
    case 'go':if(k==='media'&&!dirty)await refresh();return go(k,'',x)
    case 'reload':if(dirty&&!confirm('放弃未保存的更改并刷新？'))return;await refresh();dirty=false;return go(page)
    case 'logout':if(dirty&&!confirm('确定退出？未同步的文章副本会保留在本机。'))return;flushLocal();await api('logout',{});dirty=false;location.reload();return
    case 'new':return go('edit','post-'+Date.now().toString(36))
    case 'edit':case 'resume':return go('edit',k)
    case 'recover':return recover(k)
    case 'loadLocal':return loadLocal(k)
    case 'forget':{
      if(!confirm('删除这份未同步的本机副本？此操作不能撤销。'))return
      if(!removeLocal(k,Number(el.closest('.row').dataset.time)))return toast('本机副本已变化，请刷新后再试')
      const row=el.closest('.row'),card=row.closest('.card')
      row.remove()
      if(card&&!card.querySelector('.row'))card.remove()
      return toast('本机副本已删除')
    }
    case 'discard':if(!confirm('确认丢弃这份暂存？'))return;await api('buffer',{id:k,version:bufferToken(k)});await refresh();return go(page)
    case 'save':case 'draft':case 'publish':return submit(a)
    case 'duplicate':next.posts.unshift({...p,locked:false,title:p.title+'（副本）',slug:'post-'+Date.now().toString(36),pinned:false,status:'draft'});return commit(next)
    case 'trash':if(!confirm('将该文章移到回收站？'))return;p.status='trash';return commit(next)
    case 'restore':p.status='draft';return commit(next)
    case 'purge':if(!confirm('永久删除这篇文章和关联留言？此操作无法撤销。'))return;next.posts.splice(next.posts.indexOf(p),1);return commit(next,'posts',{buffer:k})
    case 'rename':case 'untag':{
      const old=decodeURIComponent(x)
      const value=a==='rename'?prompt('新名称',old)?.trim():k==='1'?'':'未分类'
      if(value==null||value===old||(!value&&a==='rename'))return
      if(a==='untag'&&!confirm('移除「'+old+'」？相关文章会保留。'))return
      return bulkCommit(next,page,{field:k==='1'?'tags':'category',from:old,to:value})
    }
    case 'addproject':return go('project')
    case 'project':return go('project',k)
    case 'move':{
      const n=Number(k)+Number(x);if(!next.projects[n])return
      next.projects.splice(n,0,next.projects.splice(+k,1)[0]);return commit(next)
    }
    case 'hide':next.projects[k].hidden=!next.projects[k].hidden;return commit(next)
    case 'delproject':{
      if(!confirm('从博客移除此项目及其点击统计？不会删除仓库。'))return
      const [removed]=next.projects.splice(+k,1)
      return bulkCommit(next,page,{field:'repo',from:removed.repo,to:''})
    }
    case 'note':return go('note',k)
    case 'pinnote':{
      const item=next.notes.find(n=>n.id===k)
      item.pinned=!item.pinned
      return commit(next,'notes')
    }
    case 'delnote':if(!confirm('永久删除这条碎碎念及其评论、回复和点赞？'))return;next.notes=next.notes.filter(n=>n.id!==k);return commit(next,'notes')
    case 'copyip':await navigator.clipboard.writeText(S.comments.find(c=>c.id===+k).ip);return toast('IP 已复制')
    case 'block':case 'unblock':{
      const ip=a==='block'?S.comments.find(c=>c.id===+k)?.ip:undefined
      if(a==='block'&&!confirm('禁止 '+ip+' 在留言板和文章下留言 24 小时？共用此 IP 的访客也会受到影响。'))return
      await api('moderate',{action:a,id:+k,ip})
      await refresh();return go('comments')
    }
    case 'reply':await api('moderate',{id:+k,action:'reply',text:el.closest('details').querySelector('textarea').value});await refresh();return go('comments')
    case 'mod':if(x==='delete'&&!confirm('永久删除这条留言？'))return;await api('moderate',{id:+k,action:x});await refresh();return go('comments')
    case 'addlink':$('#'+k).insertAdjacentHTML('beforeend',linkrow());return changed()
    case 'up':case 'down':case 'remove':{
      const row=el.closest('.linkrow')
      if(a==='remove')row.remove()
      else if(a==='up')row.previousElementSibling?.before(row)
      else row.nextElementSibling?.after(row)
      return changed()
    }
    case 'stash':return stash()
    case 'screen':return screen(k)
    case 'sync':{
      const slug=$('#conflict').dataset.slug
      await queue
      if(dirty)return toast('最新内容尚未保存，请先导出')
      await refresh();go('edit',slug);return historyList()
    }
    case 'history':return historyList()
    case 'version':{
      versionPost=await api('version?slug='+id+'&id='+k)
      const {diffLines}=await import('./editor-bundle.js')
      const diff=diffLines(readFields().body,versionPost.body,{timeout:400,maxEditLength:1000})
      const markup=diff?.map(part=>`<span class="${part.added?'diff-add':part.removed?'diff-del':''}">${e(part.value)}</span>`).join('')
      return modal('查看版本',`<div class="inline">${btn('history','返回版本列表')}${btn('restoreVersion','恢复到暂存','RefreshCw','primary')}</div>
        <h2>${e(versionPost.title)}</h2><p>${diff?'恢复后将增加绿色内容、移除红色内容。':'差异较多，显示历史正文。'}</p><pre class="version-text">${markup||e(versionPost.body)}</pre>`)
    }
    case 'options':$('#options').scrollIntoView({block:'start'});return
    case 'focus':{
      const focused=app.classList.toggle('focused')
      el.innerHTML=i('PanelLeft')+(focused?'退出专注':'专注')
      el.setAttribute('aria-pressed',String(focused))
      window.scrollTo(0,0);return
    }
    case 'mode':return switchMode(k)
    case 'template':return modal('插入写作模板',`<p>追加到正文末尾，已有内容会保留。</p><div class="templates">${Object.entries(templates).map(([key,[name,,body]])=>`<button data-act="useTemplate:${key}"><strong>${name}</strong><small>${body.replaceAll('#','').replaceAll('- [ ]','')}</small></button>`).join('')}</div>`)
    case 'useTemplate':{
      picker.close()
      await switchMode('markdown')
      const box=$('textarea[name=body]'),[,category,content]=templates[k]
      if(!box.value&&!editing)$('[name=category]').value=category
      box.setSelectionRange(box.value.length,box.value.length)
      return insert((box.value?'\n\n':'')+content)
    }
    case 'restoreVersion':return restoreVersion()
    case 'task':return rich?rich.command(a):insert('\n- [ ] ','\n','待办事项')
    case 'table':return rich?rich.command(a):insert('\n\n| 列一 | 列二 |\n| --- | --- |\n| 内容 | 内容 |\n\n')
    case 'import':return $('#mdfile').click()
    case 'export':{
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([$('textarea[name=body]').value],{type:'text/markdown;charset=utf-8'}))
      a.download=($('[name=slug]').value||'article')+'.md';a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);return
    }
    case 'togglepreview':{
      setMode($('.editor').classList.contains('reading')?(rich?'rich':'markdown'):'preview')
      return
    }
    case 'md':{
      if(k==='Image')return choose('body')
      if(rich)return rich.command(k)
      const fence=String.fromCharCode(96).repeat(3)
      const map={Bold:['**','**','粗体'],Italic:['*','*','斜体'],Heading2:['\n## ','\n','小标题'],Quote:['\n> ','\n','引文'],List:['\n- ','\n','列表项'],ListOrdered:['\n1. ','\n','列表项'],Code:['\n'+fence+'\n','\n'+fence+'\n','代码'],Link:['[','](https://)','链接文字']}
      return insert(...map[k])
    }
    case 'choose':return choose(k)
    case 'clear':return setImage(k,'')
    case 'moveimage':case 'removeimage':{
      const urls=noteSelection()
      const [url]=urls.splice(+k,1)
      if(a==='moveimage')urls.splice(+k+Number(x),0,url)
      syncSelection(urls)
      return changed()
    }
    case 'pick':{
      if(picker.dataset.key!=='images'){picker.close();return setImage(picker.dataset.key,k)}
      if($('#noteImages').ariaBusy==='true')return toast('请等待配图上传完成')
      const urls=noteSelection(),index=urls.indexOf(k)
      if(index>=0)urls.splice(index,1)
      else if(urls.length===9)return toast('最多 9 张配图')
      else urls.push(k)
      syncSelection(urls)
      return changed()
    }
    case 'close':picker.close();return
    case 'view':return imageInfo(k)
    case 'copy':await navigator.clipboard.writeText(location.origin+k);return toast('地址已复制')
    case 'postLink':await navigator.clipboard.writeText(location.origin+'/'+k+'.html');return toast('阅读链接已复制')
    case 'delimage':case 'cleanup':return cleanup(k)
    case 'selectAll':{
      const boxes=$$('.clean-list input'),checked=boxes.every(b=>b.checked)
      for(const b of boxes)b.checked=!checked
      return
    }
    case 'confirmCleanup':{
      const ids=$$('.clean-list input:checked').map(b=>b.value)
      if(!ids.length)return toast('请选择要删除的图片')
      if(!confirm('确认永久删除这 '+ids.length+' 张图片及对应原文件？'))return
      await api('remove-image',{ids,token:cleanupToken})
      picker.close();await refresh();go('media');return toast('已删除 '+ids.length+' 张图片')
    }
    case 'backup':{
      const r=await fetch('/api/backup',{method:'POST',headers:{'X-Ringo':'1'}})
      if(!r.ok)throw Error((await r.json()).error)
      const a=document.createElement('a')
      a.href=URL.createObjectURL(await r.blob());a.download='ringo-'+clock().slice(0,10)+'.sqlite';a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),30000)
      S.stats=(await api('state')).stats
      if(!dirty)go('system')
      toast('已生成完整备份');return
    }
  }
}
document.addEventListener('click',async event=>{
  const t=event.target.closest('[data-act]')
  if(!t||pending)return
  try{pending=true;await act(t)}catch(err){toast(err.message)}finally{pending=false}
})
document.addEventListener('input',ev=>{
  const t=ev.target
  if(t.name==='mood')for(const tag of $$('.mood-tags button'))tag.setAttribute('aria-pressed',String(t.value.trim()===tag.dataset.mood))
  if(t.id==='ipFilter'){
    const query=t.value.trim().toLowerCase()
    for(const row of $$('.commentrow'))row.hidden=!row.dataset.ip.toLowerCase().includes(query)
    $('#noIP').hidden=!!$('.commentrow:not([hidden])')
    return
  }
  if(t.closest('.url-row'))checkWebsites()
  if(t.matches('.find')){
    for(const row of $$('[data-text]'))row.hidden=!row.dataset.text.toLowerCase().includes(t.value.trim().toLowerCase())
    $('#nothing').hidden=!!$('[data-text]:not([hidden])');return
  }
  if(t.closest('main')&&!t.closest('#pass,.commentrow,#rich,#preview,.upload-settings')&&t.type!=='file'&&t.id!=='articlePass')changed()
})
document.addEventListener('submit',async event=>{
  if(event.target.id!=='pass')return
  event.preventDefault()
  const {current,password,again}=readFields()
  if(password!==again)return toast('两次密码不一致')
  try{await api('password',{current,password});dirty=false;location.reload()}catch(err){toast(err.message)}
})
document.addEventListener('keydown',ev=>{
  if(ev.key==='Escape'&&!picker.open&&app.classList.contains('focused'))return $('[data-act="focus"]').click()
  if(page!=='edit'||ev.isComposing||picker.open||!(ev.ctrlKey||ev.metaKey))return
  const key=ev.key.toLowerCase()
  if(key==='s'){ev.preventDefault();if(!pending&&!collision)stash();return}
  if(ev.target.name!=='body')return
  const action={b:'Bold',i:'Italic',k:'Link'}[key]
  if(action){ev.preventDefault();$('[data-act="md:'+action+'"]').click()}
})
document.addEventListener('change',async ev=>{
  const t=ev.target
  if(t.type!=='file')return
  if(t.id!=='mdfile'){
    const files=[...t.files]
    t.value=''
    return upload(files)
  }
  const file=t.files[0]
  t.value=''
  if(!file)return
  if(file.size>1200000)return toast('文件过大')
  try{
    const content=await file.text()
    if(!t.isConnected)return
    await switchMode('markdown')
    const box=$('[name=body]')
    if(content.length+box.value.length>300000)return toast('导入后超过 30 万字符')
    box.setSelectionRange(box.value.length,box.value.length)
    insert((box.value?'\n\n':'')+content)
    if(!$('[name=title]').value)$('[name=title]').value=file.name.replace(/\.[^.]+$/,'').slice(0,150)
    changed()
  }catch{toast('文件读取失败')}
})
document.addEventListener('paste',ev=>{if(ev.target.name==='body'&&ev.clipboardData.files.length){ev.preventDefault();upload([...ev.clipboardData.files],true)}})
document.addEventListener('dragover',ev=>{if(ev.dataTransfer.types.includes('Files'))ev.preventDefault()})
document.addEventListener('drop',ev=>{
  if(!ev.dataTransfer.files.length)return
  ev.preventDefault()
  if(ev.target.closest('.drop')||ev.target.name==='body')upload([...ev.dataTransfer.files],ev.target.name==='body')
})
window.addEventListener('beforeunload',ev=>{if(dirty){ev.preventDefault();ev.returnValue=true}})
setInterval(()=>{if(page==='edit'&&!pending)preview()},60000)
async function boot(){
  const session=await api('session')
  if(!session.logged)return login(session.setup)
  await refresh();startPage()
}
boot().catch(err=>{app.textContent=err.message+'，请刷新重试。'})
