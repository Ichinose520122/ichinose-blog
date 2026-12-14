'use strict'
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
const routes={home:['LayoutDashboard','概览'],posts:['FileText','文章管理'],tags:['Tags','分类与标签'],comments:['MessageCircle','留言管理'],media:['Images','图片库'],projects:['Blocks','项目管理'],profile:['Settings','站点资料'],style:['Palette','外观设置'],links:['Link2','导航与友链'],system:['Database','数据与安全']}
let S,d,s,page,id,filter='',dirty=false,bufferTimer,previewTimer,noticeTimer,editing,previewSeq=0,queue=Promise.resolve(),pending=false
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
    throw Error(json.error)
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
function startPage(){
  if(location.hash==='#project-urls')go('projects','','urls')
  else go('home')
}
function go(next,key='',tab=''){
  if(dirty&&!confirm(page==='edit'?'离开编辑页？请确认自动暂存已经完成。':'放弃未保存的修改？'))return
  clearTimeout(bufferTimer);clearTimeout(previewTimer);dirty=false;filter=tab;page=next;id=key
  if(page==='projects'&&filter==='urls')history.replaceState(null,'','#project-urls')
  else if(location.hash==='#project-urls')history.replaceState(null,'',location.pathname)
  const nav=Object.entries(routes).map(([k,[ico,label]])=>`${k==='posts'?'<small>内容管理</small>':k==='profile'?'<small>网站设置</small>':''}<button data-act="go:${k}" class="${k===page||(page==='edit'&&k==='posts')||(page==='project'&&k==='projects')?'active':''}">${i(ico,19)}${label}${k==='comments'&&S.comments.some(c=>!c.approved)?'<b>'+S.comments.filter(c=>!c.approved).length+'</b>':''}</button>`).join('')
  const name=routes[page]?.[1]||(page==='edit'?'文章编辑器':'编辑项目')
  document.title=name+' · '+s.site
  app.classList.remove('open')
  app.innerHTML=`<div class="shade" data-act="menu"></div><aside><div class="brand"><img src="${e(s.logo)}" alt="">${e(s.site)}</div>
    <nav>${nav}</nav><div class="logout">${btn('logout','退出登录','LogOut')}</div></aside>
    <div class="body"><header><div class="inline">${btn('menu','','Menu','mobile mini','打开菜单')}<span>管理后台</span>${i('ChevronRight',15)}<strong>${name}</strong></div>
    <div class="inline">${link('/','查看网站','ExternalLink')}<div class="avatar" title="${e(s.name)}"></div><strong>${e(s.name)}</strong></div></header><main></main></div>`
  $('main').innerHTML=({home,posts,media,projects,profile,style,links,edit,project,comments,system,tags})[page]()
  if(page==='edit')preview()
  if(page==='projects'&&filter==='urls')checkWebsites()
  window.scrollTo(0,0)
}
function home(){
  const published=d.posts.filter(p=>state(p)==='published').length
  const cards=[['文章总数',d.posts.filter(p=>p.status!=='trash').length,'FileText','posts','blue'],['已发布',published,'CircleCheck','posts:published','green'],['草稿箱',d.posts.filter(p=>p.status==='draft').length,'FilePenLine','posts:draft','gold'],['项目总数',d.projects.length,'Blocks','projects','purple']]
  return `<section class="welcome"><h1>欢迎回来，${e(s.name)}</h1><p>${clock().slice(0,10).replace('-',' 年 ').replace('-',' 月 ')} 日　${['星期日','星期一','星期二','星期三','星期四','星期五','星期六'][new Date(clock().slice(0,10)).getUTCDay()]}</p>${write()}</section>
  <div class="stats">${cards.map(([title,n,icon,r,c])=>`<button data-act="go:${r}"><span class="tile ${c}">${i(icon,23)}</span><span>${title}<b>${n}</b></span>${i('ChevronRight',16)}</button>`).join('')}</div>
  <div class="dash"><div>${panel('近期文章',postList(d.posts.filter(p=>p.status!=='trash').slice().sort((a,b)=>b.publishAt.localeCompare(a.publishAt)).slice(0,5),true),btn('go:posts','全部文章','ArrowRight','plain reverse'))}
  ${S.buffers.length?buffers():''}</div><div>${panel('快捷操作',`<div class="quick">${[['new','写文章','PenLine'],['go:media','上传图片','ImagePlus'],['addproject','添加项目','Blocks'],['go:style','调整外观','Palette'],['go:projects:urls','项目网址','Globe'],['go:links','导航与友链','Link2']].map(v=>btn(...v)).join('')}</div>`)}
  ${panel('站点概况',`<dl><dt>今日浏览</dt><dd>${S.stats.today}</dd><dt>累计浏览</dt><dd>${S.stats.views}</dd><dt>待审留言</dt><dd>${S.comments.filter(c=>!c.approved).length}</dd><dt>最近备份</dt><dd>${S.stats.backups[0]?.slice(7,17)||'暂无'}</dd></dl>`,mini('reload','RefreshCw','刷新'))}</div></div>`
}
function postList(list,simple=false){
  return list.map(p=>`<div class="row" data-text="${e([p.title,p.category,p.tags,p.slug].join(' '))}" data-state="${state(p)}">
  <button data-act="${p.status==='trash'?'restore':'edit'}:${p.slug}" class="rowtitle">${p.cover?`<img src="${e(p.cover)}">`:i('FileText',32)}
  <span><strong>${p.pinned?'↑ ':''}${e(p.title)}</strong><small>${e(p.category)}　${e(p.publishAt.replace('T',' '))}</small></span></button>
  ${badge(p)}<div class="tools">${p.status==='trash'?mini('restore:'+p.slug,'RotateCcw','还原到草稿')+mini('purge:'+p.slug,'Trash2','永久删除'):mini('edit:'+p.slug,'Pencil','编辑文章')+(simple?'':mini('duplicate:'+p.slug,'Copy','复制到草稿')+mini('trash:'+p.slug,'Trash2','移到回收站'))}</div></div>`).join('')||empty('还没有文章，写下第一篇吧。')
}
function buffers(){
  return panel('未提交的暂存',S.buffers.map(b=>`<div class="row"><span class="grow">${e(b.body.title||'未命名文章')}<small>${e(b.updated.replace('T',' '))}</small></span>${btn('resume:'+b.id,'继续编辑')}${mini('discard:'+b.id,'X','丢弃暂存')}</div>`).join(''))
}
function posts(){
  const items=d.posts.filter(p=>filter?state(p)===filter:p.status!=='trash')
  return top('文章管理',write())+(S.buffers.length?buffers():'')+`<section class="card">
  <div class="controls"><div class="tabs">${Object.entries({'':'全部',...statuses}).map(([k,l])=>btn('go:posts:'+k,l,'',k===filter?'chosen':'')).join('')}</div><input class="find" placeholder="搜索标题、分类或标签"></div>${postList(items)}<p id="nothing" hidden>未找到匹配内容</p></section>`
}
function imageInput(key,label,url,optional=false){
  return `<div class="imagefield"><span>${label}</span><input name="${key}" type="hidden" value="${e(url)}"><img alt="" src="${e(url)}" ${url?'':'hidden'}><div class="inline">${btn('choose:'+key,'选择图片','Images') + (optional?mini('clear:'+key,'X','移除图片'):'')}</div></div>`
}
function edit(){
  editing=d.posts.find(p=>p.slug===id)
  const p=S.buffers.find(b=>b.id===id)?.body||editing||{title:'',slug:id,category:'随笔',tags:'',cover:'',publishAt:clock(),allowComments:true,status:'draft',body:'',intro:''}
  const toolbar=[['Bold','加粗'],['Italic','斜体'],['Heading2','二级标题'],['Quote','引用'],['List','无序列表'],['ListOrdered','有序列表'],['Code','代码块'],['Link','链接'],['Image','插入图片']]
  return top(editing?'编辑文章':'写文章',btn('go:posts','返回列表')+btn('draft',editing&&state(editing)!=='draft'?'转为草稿':'保存草稿','Save')+btn('publish',editing&&state(editing)==='published'?'保存发布':'发布文章','Send','primary'))+
    `<div class="editor"><div><section class="card editorbody">
    <input class="titleinput" name="title" placeholder="文章标题" aria-label="文章标题" maxlength="150" value="${e(p.title)}">
    <div class="toolbar">${toolbar.map(([icon,title])=>mini('md:'+icon,icon,title)).join('')}${btn('togglepreview','预览','Eye','plain')}</div>
    <textarea name="body" placeholder="用 Markdown 写下正文，可粘贴或拖放图片…" aria-label="文章正文">${e(p.body)}</textarea>
    <div class="foot"><span id="count"></span><span id="auto">${S.buffers.some(b=>b.id===id)?'已载入上次暂存':'修改后自动暂存'}</span></div>
    </section>${panel('实时预览','<div id="preview" class="prose"></div>','','preview')}</div>
    <div>${panel('发布设置',`<div class="form">${field('publishAt','发布时间（北京时间）',p.publishAt,'datetime-local')}
    <small>选择未来时间后点击「定时发布」。</small>
    ${field('category','分类',p.category,'text','list="cats"')}<datalist id="cats">${[...new Set(d.posts.map(x=>x.category))].map(c=>`<option value="${e(c)}">`).join('')}</datalist>
    ${field('tags','标签（逗号分隔）',p.tags)}${select('repo','关联项目',p.repo,[['','不关联'],...d.projects.map(q=>[q.repo,q.name])])}
    ${field('slug','文章地址',p.slug,'text','maxlength="100"')}${toggle('pinned','首页置顶',p.pinned)}${toggle('allowComments','允许留言（需全站开启）',p.allowComments)}</div>`)}
    ${panel('文章摘要',area('intro','留空时自动截取正文',p.intro))}
    ${panel('封面',imageInput('cover','文章列表与详情页',p.cover,true))}</div></div>`
}
function preview(){
  const article=readFields()
  $('#count').textContent=article.body.length+' 字符'
  $('[data-act="publish"]').innerHTML=i('Send')+(article.publishAt>clock()?'定时发布':editing&&state(editing)==='published'?'保存发布':'发布文章')
  const seq=++previewSeq
  clearTimeout(previewTimer)
  previewTimer=setTimeout(async()=>{
    try{const {html}=await api('preview',{body:article.body})
    if(page==='edit'&&seq===previewSeq)$('#preview').innerHTML=`<h2>${e(article.title)}</h2>${article.cover?`<img src="${e(article.cover)}">`:''}${html}`}
    catch(err){toast(err.message)}
  },220)
}
function autosave(){
  clearTimeout(bufferTimer);preview()
  const current=id,post=readFields(),rev=S.rev
  $('#auto').textContent='正在暂存…'
  bufferTimer=setTimeout(()=>{
    queue=queue.then(async()=>{
      await api('buffer',{id:current,post,rev})
      S.buffers=[{id:current,body:post,updated:clock()},...S.buffers.filter(b=>b.id!==current)]
      if(page==='edit'&&id===current){$('#auto').textContent='已暂存 · '+clock().slice(11);dirty=JSON.stringify(post)!==JSON.stringify(readFields())}
    }).catch(err=>{if($('#auto'))$('#auto').textContent='暂存失败';toast(err.message)})
  },800)
}
function tags(){
  const list=tag=>[...new Set(d.posts.flatMap(p=>tag?p.tags.split(/[,，]/).map(t=>t.trim()).filter(Boolean):[p.category]))].map(t=>{
    const count=d.posts.filter(p=>tag?p.tags.split(/[,，]/).map(x=>x.trim()).includes(t):p.category===t).length
    return `<div class="row"><strong class="grow">${e(t)}</strong><small>${count} 篇</small>${mini('rename:'+Number(tag)+':'+encodeURIComponent(t),'Pencil','批量改名')}${mini('untag:'+Number(tag)+':'+encodeURIComponent(t),'Trash2','移除')}</div>`
  }).join('')||empty()
  return top('分类与标签')+'<p class="sub">在文章编辑器中输入新分类或标签即可创建。批量修改也会应用于草稿及回收站。</p><div class="twocol">'+panel('分类',list(false))+panel('标签',list(true))+'</div>'
}
function comments(){
  return top('留言管理',btn('reload','刷新','RefreshCw'))+panel(s.comments?'留言已开启':'全站留言已关闭',S.comments.map(c=>`<div class="commentrow"><strong>${e(c.author)} · ${c.approved?'已公开':'待审核'}</strong><small>${e(c.created)} · ${e(c.slug)}</small><p>${e(c.body)}</p>${btn('mod:'+c.id+':'+(c.approved?'hide':'approve'),c.approved?'撤回':'通过','Check')} ${mini('mod:'+c.id+':delete','Trash2','删除')}</div>`).join('')||empty('暂无留言'),btn('go:profile','留言设置','Settings','plain'))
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
  ${field('name','项目名称',p.name)}${field('repo','唯一标识（用于关联文章）',p.repo)}${field('group','项目分组',p.group)}${field('summary','首页简述',p.summary)}
  ${field('url','项目网址（优先打开）',p.url,'text','inputmode="url" placeholder="填写自己的域名或网址"')}${field('source','源码地址（两种地址至少填写一个）',p.source)}
  ${select('icon','图标',p.icon,[['chat','聊天'],['photo','图库'],['play','播放'],['bot','机器人'],['globe','地球'],['cloud','云'],['panel','面板'],['box','模型']])}
  ${select('color','图标颜色',p.color,[['blue','蓝'],['green','绿'],['purple','紫'],['orange','橙'],['cyan','青']])}
  ${toggle('featured','加入首页精选',p.featured)}${toggle('hidden','全站隐藏项目',p.hidden)}</div><br>${area('description','项目介绍',p.description)}`)
}
function profile(){
  return top('站点资料',save())+`<div class="twocol"><div>${panel('基本信息',`<div class="form">${field('site','站点名称',s.site)}${field('name','作者署名',s.name)}${field('tagline','首页寄语',s.tagline)}${field('github','GitHub 用户名',s.github)}${field('footer','页脚文字（留空自动生成年份）',s.footer)}</div>`)}</div><div>
  ${panel('公告与互动',`<div class="form">${area('announcement','首页公告（留空隐藏）',s.announcement,2)}${toggle('comments','允许读者留言，审核后公开',s.comments)}${toggle('stats','统计访客页面浏览次数',s.stats)}</div>`)}
  ${panel('关于页',area('about','支持 Markdown',s.about,9))}</div></div>`
}
function style(){
  const num=(k,l,min,max)=>field(k,l+' ('+min+'–'+max+')',s[k],'number',`min="${min}" max="${max}"`)
  return top('外观设置',save())+`<div class="twocol"><div>${panel('品牌与主图',`<div class="form">${imageInput('logo','站点图标',s.logo)}${imageInput('banner','首页插画',s.banner)}
  <div class="form two">${field('accent','主题色',s.accent,'color')}${field('heroColor','主图文字色',s.heroColor,'color')}
  ${select('theme','访客默认主题',s.theme,[['light','浅色'],['dark','深色'],['auto','跟随系统']])}
  ${select('font','主图字体',s.font,[['kai','楷体'],['serif','衬线'],['sans','无衬线']])}
  ${num('heroHeight','桌面高度 vw',18,45)}${num('position','手机焦点 %',0,100)}${num('shade','压暗程度 %',0,90)}${num('radius','图片圆角 px',0,32)}</div></div>`)}</div><div>
  ${panel('首页布局',`<div class="form two">${field('postTitle','文章栏目标题',s.postTitle)}${field('projectTitle','项目栏目标题',s.projectTitle)}${num('limit','文章数量',1,30)}${num('featured','精选项目数量',1,30)}${num('width','内容宽度 px',940,1450)}</div>`)}
  ${panel('显示选项',`<div class="form">${Object.entries({showHero:'首页主图',showPlane:'纸飞机装饰',showShortcuts:'主图快捷入口',showCategories:'首页文章分类',showProjects:'精选项目栏',showGithub:'GitHub 链接',showSearch:'站内搜索',showTheme:'明暗模式切换',showDate:'文章日期',showTime:'预计阅读时间'}).map(([k,l])=>toggle(k,l,s[k]??true)).join('')}</div>`)}</div></div>`
}
const linkrow=(l={})=>`<div class="linkrow"><input aria-label="名称" placeholder="名称" value="${e(l.name)}"><input aria-label="地址" placeholder="https:// 或 /路径" value="${e(l.url)}">${mini('up','ArrowUp','上移')}${mini('down','ArrowDown','下移')}${mini('remove','Trash2','移除')}</div>`
function links(){
  return top('导航与友链',save())+['nav','friends'].map(k=>panel(k==='nav'?'顶部导航':'关于页 · 友情链接',`<div id="${k}">${s[k].map(linkrow).join('')}</div>`,btn('addlink:'+k,'添加链接','Plus','plain'))).join('')
}
const builtin=['seaside.webp','music.webp','gallery.webp','cinema.webp','apple.svg'].map((name,n)=>({name:['海边','一起听','小洛克','影院','苹果'][n],src:'/assets/'+name}))
function gallery(selecting=false){
  return `<label class="drop">${i('CloudUpload',25)}点击或拖入图片 · 支持多选 <small>PNG、JPEG、WebP、GIF，每张最多 12 MB</small><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden></label>
  <div class="gallery">${[...S.media,...builtin].map(m=>{
    const url=m.src||'/media/'+m.id
    return `<div><button class="thumb" data-act="${selecting?'pick':'view'}:${url}"><img src="${url}" alt="${e(m.name)}" loading="lazy"></button>
    <div class="inline"><div class="grow">${e(m.name)}<small>${m.id?size(m.size):'内置'}</small></div>${selecting?mini('pick:'+url,'Check','使用'):mini('copy:'+url,'Copy','复制地址')+(m.id?mini('delimage:'+m.id,'Trash2','删除'):'')}</div></div>`
  }).join('')}</div>`
}
function media(){return top('图片库')+gallery()}
function system(){
  return top('数据与安全',btn('reload','刷新','RefreshCw'))+`<div class="twocol"><div>${panel('数据备份',`<div class="form">${toggle('backup','每日自动备份，保留最近 7 天',s.backup)}
    <small>备份包含文章、图片、设置、留言及密码哈希，请妥善保管。手动下载同时更新当天备份。恢复方法见说明文件。</small>
    <div class="inline">${btn('save','保存设置','Save')}${btn('backup','下载备份','Download','primary')}</div></div>`)}
    ${panel('本机备份记录',S.stats.backups.map(x=>`<p>${e(x)}</p>`).join('')||empty('还没有备份'))}</div><div>
    ${panel('修改管理密码',`<form id="pass" class="form">${field('current','原密码','','password','autocomplete="current-password" required')}${field('password','新密码（至少 12 个字符）','','password','autocomplete="new-password" required minlength="12"')}${field('again','确认新密码','','password','autocomplete="new-password" required')}<button class="primary">更新密码并退出所有会话</button></form>`)}
    ${panel('系统状态',`<dl><dt>运行环境</dt><dd>Node.js ${e(S.stats.version)}</dd><dt>数据库与日志</dt><dd>${size(S.stats.bytes)}</dd><dt>上传图片</dt><dd>${S.media.length} 张</dd><dt>时区</dt><dd>北京时间</dd></dl>`)}</div></div>`
}
function readFields(){
  return Object.fromEntries($$('main [name]').map(el=>[el.name,el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value]))
}
async function commit(next=d,route=page,extra={}){
  clearTimeout(bufferTimer)
  await queue
  assign(await api('save',{data:next,rev:S.rev,...extra}))
  dirty=false;go(route);toast('已保存，前台已同步')
}
async function submit(action){
  const next=structuredClone(d),v=readFields()
  if(page==='edit'){
    if(!v.title.trim())return toast('请填写文章标题')
    const exists=editing&&state(editing)==='published'
    if(exists&&(action==='draft'||v.publishAt>clock())&&!confirm('这会让当前文章暂时从网站下线，确定继续？'))return
    if(!v.intro.trim())v.intro=v.body.replace(/!\[[^\]]*]\([^)]*\)/g,'').replace(/[#>*_`]/g,'').slice(0,100)
    v.status=action==='draft'?'draft':v.publishAt>clock()?'scheduled':'published'
    if(editing)next.posts[d.posts.indexOf(editing)]=v
    else next.posts.unshift(v)
    return commit(next,'posts',{buffer:id,rename:{old:id,next:v.slug}})
  }
  if(page==='projects'&&filter==='urls'){
    const {urls,invalid}=checkWebsites()
    if(invalid){invalid.focus();return toast('请先修正网址')}
    next.projects.forEach((p,n)=>p.url=urls[n])
    return commit(next,'projects')
  }
  if(page==='project'){
    try{v.url=website(v.url)}catch(err){$('input[name=url]').focus();return toast(err instanceof TypeError?'网址格式不正确':err.message)}
    v.source=v.source.trim()
    if(id==='')next.projects.push(v)
    else{
      const old=d.projects[id].repo
      for(const p of next.posts)if(p.repo===old)p.repo=v.repo
      next.projects[id]=v
    }
    return commit(next,'projects')
  }
  if(page==='links'){
    for(const key of ['friends','nav'])next.settings[key]=$$('#'+key+' .linkrow').map(row=>({name:row.children[0].value.trim(),url:row.children[1].value.trim()}))
  }else if(page==='system')next.settings.backup=v.backup
  else Object.assign(next.settings,v)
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
  picker.innerHTML=top('选择图片',mini('close','X','关闭'))+gallery(true)
  if(!picker.open)picker.showModal()
}
function setImage(key,url){
  if(key==='body')insert('![图片]('+url+')')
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
  try{
    for(const file of files){
      if(file.size>12*1024*1024)throw Error('单张图片不能超过 12 MB')
      toast('正在上传 '+file.name)
      const r=await fetch('/api/upload?name='+encodeURIComponent(file.name),{method:'POST',headers:{'X-Ringo':'1'},body:file})
      const m=await r.json();if(!r.ok)throw Error(m.error)
      S.media.unshift(m);urls.push('/media/'+m.id)
    }
    toast('已上传 '+urls.length+' 张图片')
  }catch(err){toast(err.message)}
  if(target!==page||id!==record)return
  if(inline&&urls.length)insert(urls.map(url=>'![图片]('+url+')').join('\n'))
  else if(picker.open)choose(picker.dataset.key)
  else if(page==='media')$('main').innerHTML=media()
}
async function act(el){
  const [a,k,x]=el.dataset.act.split(':')
  const next=structuredClone(d),p=next.posts.find(o=>o.slug===k)
  switch(a){
    case 'menu':app.classList.toggle('open');return
    case 'go':return go(k,'',x)
    case 'reload':if(dirty&&!confirm('放弃未保存的更改并刷新？'))return;await refresh();dirty=false;return go(page)
    case 'logout':if(dirty&&!confirm('确定退出并放弃未保存的修改？'))return;await api('logout',{});dirty=false;location.reload();return
    case 'new':return go('edit','post-'+Date.now().toString(36))
    case 'edit':case 'resume':return go('edit',k)
    case 'discard':if(!confirm('确认丢弃这份暂存？'))return;await api('buffer',{id:k});await refresh();return go(page)
    case 'save':case 'draft':case 'publish':return submit(a)
    case 'duplicate':next.posts.unshift({...p,title:p.title+'（副本）',slug:'post-'+Date.now().toString(36),pinned:false,status:'draft'});return commit(next)
    case 'trash':if(!confirm('将该文章移到回收站？'))return;p.status='trash';return commit(next)
    case 'restore':p.status='draft';return commit(next)
    case 'purge':if(!confirm('永久删除这篇文章和关联留言？此操作无法撤销。'))return;next.posts.splice(next.posts.indexOf(p),1);return commit(next,'posts',{buffer:k})
    case 'rename':case 'untag':{
      const old=decodeURIComponent(x)
      const value=a==='rename'?prompt('新名称',old)?.trim():k==='1'?'':'未分类'
      if(value==null||value===old||(!value&&a==='rename'))return
      if(a==='untag'&&!confirm('移除「'+old+'」？相关文章会保留。'))return
      for(const item of next.posts){
        if(k==='1')item.tags=[...new Set(item.tags.split(/[,，]/).map(t=>t.trim()===old?value:t.trim()).filter(Boolean))].join(', ')
        else if(item.category===old)item.category=value
      }
      return commit(next)
    }
    case 'addproject':return go('project')
    case 'project':return go('project',k)
    case 'move':{
      const n=Number(k)+Number(x);if(!next.projects[n])return
      next.projects.splice(n,0,next.projects.splice(+k,1)[0]);return commit(next)
    }
    case 'hide':next.projects[k].hidden=!next.projects[k].hidden;return commit(next)
    case 'delproject':if(!confirm('从博客移除此项目？不会删除仓库。'))return;for(const item of next.posts)if(item.repo===next.projects[k].repo)item.repo='';next.projects.splice(+k,1);return commit(next)
    case 'mod':if(x==='delete'&&!confirm('永久删除这条留言？'))return;await api('moderate',{id:+k,action:x});await refresh();return go('comments')
    case 'addlink':$('#'+k).insertAdjacentHTML('beforeend',linkrow());return changed()
    case 'up':case 'down':case 'remove':{
      const row=el.closest('.linkrow')
      if(a==='remove')row.remove()
      else if(a==='up')row.previousElementSibling?.before(row)
      else row.nextElementSibling?.after(row)
      return changed()
    }
    case 'togglepreview':$('.editor').classList.toggle('reading');el.textContent=$('.editor').classList.contains('reading')?'继续编辑':'预览';return
    case 'md':{
      if(k==='Image')return choose('body')
      const fence=String.fromCharCode(96).repeat(3)
      const map={Bold:['**','**','粗体'],Italic:['*','*','斜体'],Heading2:['\n## ','\n','小标题'],Quote:['\n> ','\n','引文'],List:['\n- ','\n','列表项'],ListOrdered:['\n1. ','\n','列表项'],Code:['\n'+fence+'\n','\n'+fence+'\n','代码'],Link:['[','](https://)','链接文字']}
      return insert(...map[k])
    }
    case 'choose':return choose(k)
    case 'clear':return setImage(k,'')
    case 'pick':picker.close();return setImage(picker.dataset.key,k)
    case 'close':picker.close();return
    case 'view':window.open(k,'_blank','noopener');return
    case 'copy':await navigator.clipboard.writeText(location.origin+k);return toast('地址已复制')
    case 'delimage':if(!confirm('删除这张图片？'))return;await api('remove-image',{id:k});await refresh();return go('media')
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
  if(t.closest('.url-row'))checkWebsites()
  if(t.matches('.find')){
    for(const row of $$('[data-text]'))row.hidden=!row.dataset.text.toLowerCase().includes(t.value.trim().toLowerCase())
    $('#nothing').hidden=!!$('[data-text]:not([hidden])');return
  }
  if(t.closest('main')&&!t.closest('#pass')&&t.type!=='file')changed()
})
document.addEventListener('submit',async event=>{
  if(event.target.id!=='pass')return
  event.preventDefault()
  const {current,password,again}=readFields()
  if(password!==again)return toast('两次密码不一致')
  try{await api('password',{current,password});dirty=false;location.reload()}catch(err){toast(err.message)}
})
document.addEventListener('change',ev=>{if(ev.target.type==='file')upload(ev.target.files)})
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
