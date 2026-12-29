import { profile,projects,posts } from './content.mjs'
import { Marked } from './vendor/marked.mjs'
export function requireThat(ok,message='参数无效',status=400){
  if(!ok) throw Object.assign(new Error(message),{status})
}
export const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
export const builtin=['seaside','music','gallery','cinema'].map(x=>'/assets/'+x+'.webp').concat('/assets/apple.svg')
export const nowCN=()=>new Date(Date.now()+28800000).toISOString().slice(0,16)
export const live=p=>p.status==='published'||(p.status==='scheduled' && p.publishAt<=nowCN())
export const visibleNote=(s,n)=>s.showNotes&&!n.hidden&&n.publishAt<=nowCN()
export const noteDiscussion=(s,n)=>s.noteComments&&n.allowComments!==false
export const defaults={
  noteComments:true,
  commentGap:20,commentTenMinutes:5,commentDay:20,showUpdates:true,showPhotos:true,showNotes:true,guestbook:true,photoInterval:8,updateLimit:4,
  showRecentComments:true,recentCommentPosition:'updates',recentCommentLimit:3,recentCommentSource:'all',
  showCommentAvatar:true,showCommentReply:true,showCommentSource:true,
  showNow:true,nowPlaying:'',nowListening:'',nowBuilding:'',nowWatching:'',nowNext:'',nowUpdated:'',
  photoOrder:'random',photoThumbs:true,photoAutoplay:true,keepOriginal:false,mobileFeed:'compact',
  mobileLimit:3,showBackTop:true
}
export const initial={
  notes:[],
  settings:{...defaults,...profile,logo:builtin[4],banner:builtin[0],accent:'#2378ce',heroColor:'#123253',theme:'light',
    about:'这里是{{site}}，一个记录个人项目和游戏日常的小站。\n\n我在维护自己的 Fiora 聊天站。除了发消息，还可以和朋友一起听歌、开一间同步放映室。玩《洛克王国：世界》时留下的截图，也有了自己的相册。\n\n欢迎翻翻[项目列表](/projects.html)，或到 [GitHub](https://github.com/Ichinose520122) 看看代码。',
    announcement:'',footer:'',postTitle:'最近文章',projectTitle:'精选项目',limit:5,featured:5,
    showHero:true,showProjects:true,showGithub:true,showSearch:true,showTheme:true,showPlane:true,showDate:true,showTime:true,
    showShortcuts:true,showCategories:true,
    comments:false,stats:true,backup:true,radius:13,heroHeight:27,position:63,shade:0,font:'kai',width:1136,
    nav:[['首页','/'],['项目','/projects.html'],['归档','/archive.html'],['关于','/about.html']].map(([name,url])=>({name,url})),friends:[]},
  projects:projects.map(p=>({...p,url:'',source:'https://github.com/'+profile.github+'/'+p.repo,hidden:false,featured:true})),
  posts:posts.map(p=>({...p,body:p.body.join('\n\n'),cover:'/assets/'+p.cover+'.webp',tags:'',pinned:false,status:'published',publishAt:p.date+'T00:00',allowComments:true}))
}
function safe(url){
  if(!url||/[\s\\<>"\x00-\x1f]/.test(url))return false
  if(/^\/(?!\/)/.test(url)||/^#[\w-]+$/.test(url))return true
  try{return /^https?:\/\//i.test(url)&&Boolean(new URL(url).host)}catch{return false}
}
const md=new Marked({gfm:true,breaks:true,renderer:{
  html({text}){return esc(text)},
  link({href,tokens}){const label=this.parser.parseInline(tokens);return safe(href)?`<a href="${esc(href)}" rel="noopener noreferrer">${label}</a>`:label},
  image({href,text}){return safe(href)?`<img loading="lazy" src="${esc(href)}" alt="${esc(text)}">`:esc(text)},
  code({text,lang}){
    const language=(lang||'').split(/\s/)[0]
    const highlighted=/^(js|jsx|ts|tsx|javascript|typescript|python|py|json|sh|bash|sql|go|java|css|c|cpp)$/i.test(language)
      ? text.split(/(\/\/[^\n]*|#[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\b(?:export|import|return|class|if|else|while|for|new|function|var|const|let|true|false|null|async|await|def|from|in|as|print|int|void|func|package|SELECT|FROM|WHERE|\d+)\b)/g)
        .map((v,i)=>i%2?`<span class="${/^(#|\/\/)/.test(v)?'comment':/^["']/.test(v)?'str':'kw'}">${esc(v)}</span>`:esc(v)).join(''):esc(text)
    return `<pre><code>${highlighted}</code></pre>`
  }
}})
export const markdown=text=>md.parse(text)
// Older sites may still use the unedited introductory sentence.
export function upgrade(data){
  data.notes??=[]
  for(const note of Array.isArray(data.notes)?data.notes:[]){
    if(note && typeof note==='object'){
      note.pinned??=false
      note.mood??=''
      if(note.mood==='🥲 低落')note.mood='😔 低落'
      note.allowComments??=true
      if(note.images===undefined)note.images=note.image?[note.image]:[]
      delete note.image
    }
  }
  for(const post of Array.isArray(data.posts)?data.posts:[]){
    if(post?.autoIntro===undefined&&typeof post?.body==='string'){
      const legacy=post.body.replace(/!\[[^\]]*]\([^)]*\)/g,'').replace(/[#>*_`]/g,'').slice(0,100)
      post.autoIntro=!post.intro||post.intro===legacy
    }
  }
  const s=data.settings
  if(!s)return
  for(const [key,value] of Object.entries(defaults))s[key]??=value
  if(typeof s.about==='string')s.about=s.about.replace(/^这里是林檎手记，一个记录个人项目和游戏日常的小站。/,'这里是{{site}}，一个记录个人项目和游戏日常的小站。')
}
export function summary(body){
  return markdown(body).replace(/<[^>]+>/g,' ').replace(/&(?:amp|lt|gt|quot|#39);/g,v=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'"}[v]))
    .replace(/\s+/g,' ').trim().slice(0,100)
}
function str(s,n=200,must=false){requireThat(typeof s==='string'&&s.length<=n&&(!must||s.trim()),'请填写必填项并检查长度（最多 '+n+' 字）')}
export function validate(data,hasImage){
  upgrade(data)
  const {settings:s,projects,posts}=data
  const picture=v=>requireThat(builtin.includes(v)||(/^\/media\/[a-f0-9-]{36}$/.test(v)&&hasImage(v.slice(7))),'请从图库选择有效图片')
  const url=v=>{str(v,1500,true);requireThat(safe(v),'网址应以 https://、http:// 或 / 开头')}
  const bool=v=>requireThat(typeof v==='boolean')
  requireThat(s&&Array.isArray(projects)&&Array.isArray(posts))
  for(const key of ['showShortcuts','showCategories'])s[key]??=true
  for(const key of Object.keys(initial.settings)){
    if(typeof initial.settings[key]==='boolean')bool(s[key])
    if(typeof initial.settings[key]==='string')str(s[key],key==='about'?50000:500)
  }
  str(s.site,24,true);str(s.name,28,true);str(s.tagline,100)
  picture(s.logo);picture(s.banner)
  requireThat(['light','dark','auto'].includes(s.theme)&&['kai','sans','serif'].includes(s.font))
  requireThat(['updates','album'].includes(s.recentCommentPosition),'请选择最近留言位置')
  requireThat(['random','latest'].includes(s.photoOrder),'请选择相册排序')
  requireThat(['compact','reading'].includes(s.mobileFeed),'请选择手机文章布局')
  requireThat(Number.isInteger(s.mobileLimit)&&s.mobileLimit>=1&&s.mobileLimit<=10,'手机文章数量应为 1 到 10 的整数')
  for(const k of ['nowPlaying','nowListening','nowBuilding','nowWatching','nowNext'])str(s[k],70)
  requireThat(!s.nowUpdated||/^\d{4}-\d\d-\d\d$/.test(s.nowUpdated))
  requireThat(['all','guestbook','posts','notes'].includes(s.recentCommentSource),'请选择最近留言来源')
  requireThat(Number.isInteger(s.recentCommentLimit)&&s.recentCommentLimit>=1&&s.recentCommentLimit<=10,'最近留言条数应为 1 到 10 的整数')
  for(const c of [s.accent,s.heroColor])requireThat(/^#[\da-f]{6}$/i.test(c))
  for(const [key,min,max] of [['commentGap',5,300],['commentTenMinutes',1,30],['commentDay',1,200],['photoInterval',4,60],['updateLimit',1,10],['limit',1,30],['featured',1,30],['radius',0,32],['heroHeight',18,45],['position',0,100],['shade',0,90],['width',940,1450]])
    requireThat(Number.isInteger(s[key])&&s[key]>=min&&s[key]<=max,'数值需要在 '+min+' 到 '+max+' 之间')
  for(const list of [s.nav,s.friends]){
    requireThat(Array.isArray(list)&&list.length<=60)
    for(const l of list){str(l.name,32,true);url(l.url)}
  }
  const repos=new Set()
  for(const p of projects){
    for(const key of ['name','group','repo'])str(p[key],80,true)
    if(p.shortLabel!==undefined)str(p.shortLabel,12)
    str(p.summary,100);str(p.description,1500);bool(p.hidden);bool(p.featured)
    if(p.url)url(p.url);if(p.source)url(p.source)
    requireThat(p.source||p.url,'项目至少需要一个链接')
    requireThat(!repos.has(p.repo),'项目标识不能重复');repos.add(p.repo)
    requireThat('chat photo play bot globe cloud panel box'.split(' ').includes(p.icon)&&'green blue orange cyan purple'.split(' ').includes(p.color))
  }
  requireThat(Array.isArray(data.notes))
  const noteIds=new Set()
  for(const note of data.notes){
    requireThat(typeof note.id==='string'&&/^[a-z0-9-]{1,64}$/.test(note.id)&&!noteIds.has(note.id),'动态编号无效')
    noteIds.add(note.id)
    str(note.body,1500,true);str(note.repo,80);bool(note.hidden)
    bool(note.pinned);bool(note.allowComments);str(note.mood,20)
    requireThat(Array.isArray(note.images)&&note.images.length<=9,'每条碎碎念最多配 9 张图')
    requireThat(new Set(note.images).size===note.images.length,'配图不能重复')
    for(const url of note.images){
      str(url,100,true)
      picture(url)
    }
    requireThat(typeof note.publishAt==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(note.publishAt)&&Number.isFinite(Date.parse(note.publishAt+'+08:00')),'请填写动态发布时间')
  }
  const slugs=new Set(['index','about','projects','archive','admin'])
  for(const p of posts){
    str(p.title,150,true);str(p.slug,100,true);str(p.category,40,true);str(p.tags,300);str(p.intro,1000)
    str(p.body,300000);str(p.repo,80);bool(p.pinned);bool(p.allowComments)
    requireThat(/^[a-z0-9][a-z0-9-]*$/.test(p.slug)&&!slugs.has(p.slug),'文章地址重复、保留或格式无效');slugs.add(p.slug)
    if(p.autoIntro!==undefined)bool(p.autoIntro)
    if(p.autoIntro||(!p.intro.trim()&&p.autoIntro===undefined)){p.autoIntro=true;p.intro=summary(p.body)}
    if(p.cover)picture(p.cover)
    if(p.series!==undefined)str(p.series,60)
    for(const k of ['focusX','focusY'])if(p[k]!==undefined)requireThat(Number.isInteger(p[k])&&p[k]>=0&&p[k]<=100,'封面焦点应在 0 至 100 之间')
    if(p.coverRatio!==undefined)requireThat(['wide','standard','natural'].includes(p.coverRatio))
    if(p.locked!==undefined)bool(p.locked)
    requireThat(['draft','published','scheduled','trash'].includes(p.status))
    requireThat(typeof p.publishAt==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(p.publishAt)&&Number.isFinite(Date.parse(p.publishAt+'+08:00')),'请填写有效的发布时间')
    p.date=p.publishAt.slice(0,10)
  }
}
