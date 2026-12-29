import sharp from 'sharp'
import {randomUUID} from 'node:crypto'
import {markdown,nowCN,requireThat as check} from './model.mjs'

const maxPixels=50_000_000
const idPattern=/^\/media\/([a-f0-9-]{36})$/
const urlPattern=/\/media\/([a-f0-9-]{36})/g
const status={draft:'草稿',published:'文章',scheduled:'定时',trash:'回收站'}
const articleLabel=p=>(p.locked?'密码文章':status[p.status])+' · '+p.title+' (/'+p.slug+'.html)'

// Decoding and re-encoding strips EXIF, ICC, XMP and other source metadata.
// Only the explicitly retained, admin-only download may contain the original tags.
export async function derivatives(bytes){
  try{
    const options={limitInputPixels:maxPixels,failOn:'error'}
    const meta=await sharp(bytes,options).metadata()
    check(['png','jpeg','gif','webp'].includes(meta.format),'仅支持 PNG、JPEG、WebP 和 GIF 图片')
    const frames=meta.pages||1
    check(frames<=300&&meta.width*(meta.pageHeight||meta.height)*frames<=maxPixels,'图片尺寸或总帧数过大')
    const resize=(edge,animated)=>sharp(bytes,{...options,animated}).rotate()
      .resize({width:edge,height:edge,fit:'inside',withoutEnlargement:true})
    const thumb=await resize(480,false).webp({quality:80}).toBuffer()
    const {data,info}=await resize(2048,frames>1).webp({quality:88}).toBuffer({resolveWithObject:true})
    return {thumb,reading:data,width:info.width,height:info.pageHeight||info.height,originalType:'image/'+meta.format}
  }catch(err){
    if(err.status)throw err
    check(false,'图片损坏、尺寸过大或无法解码，请换一张图片')
  }
}

// Count actual rendered media as readable. Textual references in drafts,
// code examples and historical versions only prevent deletion.
export function references(data,origin){
  const index=new Map()
  function record(id,label,visible,after='',locked=''){
    if(!index.has(id))index.set(id,[])
    const refs=index.get(id)
    if(!refs.some(r=>r.label===label&&r.visible===visible&&r.after===after&&r.locked===locked))
      refs.push({label,visible,after,locked})
  }
  function direct(url,...args){
    if(!url)return
    try{
      const target=new URL(url,origin)
      const id=target.origin===origin&&target.pathname.match(idPattern)?.[1]
      if(id)record(id,...args)
    }catch{}
  }
  function prose(body,...args){
    if(!body.includes('/media/'))return
    for(const match of markdown(body).matchAll(/<(?:img|a)\b[^>]*?\s(?:src|href)="([^"]+)"/g))direct(match[1],...args)
  }
  const s=data.settings
  direct(s.logo,'站点图标',true)
  direct(s.banner,'网站主图',true)
  prose(s.about,'关于页面',true)
  for(const l of [...s.nav,...s.friends])direct(l.url,'站点链接 · '+l.name,true)
  for(const project of data.projects)for(const link of [project.url,project.source])direct(link,'项目 · '+project.name,!project.hidden)
  for(const n of data.notes)for(const url of n.images)
    direct(url,'碎碎念 · '+n.body.slice(0,32),s.showNotes&&!n.hidden,n.publishAt)
  for(const p of data.posts){
    const args=[articleLabel(p),
      ['published','scheduled'].includes(p.status),p.status==='scheduled'?p.publishAt:'',p.locked?p.slug:'']
    direct(p.cover,...args)
    prose(p.body,...args)
  }
  return index
}
const readable=(refs,canOpen=()=>false)=>refs.some(r=>r.visible&&(!r.after||r.after<=nowCN())&&(!r.locked||canOpen(r.locked)))
export function mediaStore(db,read,origin){
  db.exec('CREATE TABLE IF NOT EXISTS image_files(id TEXT PRIMARY KEY REFERENCES media(id) ON DELETE CASCADE,thumb BLOB NOT NULL,width INTEGER,height INTEGER,original BLOB,originalType TEXT)')
  const all=(q,...a)=>db.prepare(q).all(...a),get=(q,...a)=>db.prepare(q).get(...a)
  let current,refs
  function index(){
    const {data,rev}=read()
    if(rev!==current){refs=references(data,origin);current=rev}
    return refs
  }
  function usage(){
    const used=new Map()
    const protect=(raw,label)=>{
      for(const [,id] of raw.matchAll(urlPattern)){
        if(!used.has(id))used.set(id,new Set())
        const names=used.get(id)
        if(label||!names.size)names.add(label||'站内引用')
      }
    }
    for(const [id,entries] of index())used.set(id,new Set(entries.map(r=>r.label)))
    const data=read().data
    for(const p of data.posts)protect(JSON.stringify(p),articleLabel(p))
    protect(JSON.stringify([data.settings,data.projects,data.notes]),'')
    for(const [table,label] of [['buffers','暂存'],['revisions','历史版本']]){
      for(const row of db.prepare("SELECT body FROM "+table+" WHERE instr(body,'/media/')").iterate()){
        protect(row.body,label+' · '+(JSON.parse(row.body).title||'未命名文章'))
      }
    }
    return used
  }
  function list(){
    const used=usage()
    return all('SELECT m.id,m.name,length(m.bytes) AS readingSize,ifnull(length(f.thumb),0) AS thumbSize,ifnull(length(f.original),0) AS originalSize,f.width,f.height FROM media m LEFT JOIN image_files f USING(id) ORDER BY m.rowid DESC')
      .map(m=>({...m,size:m.readingSize+m.thumbSize+m.originalSize,refs:[...(used.get(m.id)||[])],public:readable(index().get(m.id)||[])}))
  }
  function put(id,name,files,original,legacy=false){
    db.exec('BEGIN IMMEDIATE')
    try{
      if(legacy){
        if(!get('SELECT id FROM media WHERE id=?',id)||get('SELECT id FROM image_files WHERE id=?',id)){db.exec('ROLLBACK');return}
        db.prepare("UPDATE media SET type='image/webp',bytes=? WHERE id=?").run(files.reading,id)
      }else db.prepare("INSERT INTO media VALUES(?,?,'image/webp',?)").run(id,name,files.reading)
      db.prepare('INSERT INTO image_files VALUES(?,?,?,?,?,?)').run(id,files.thumb,files.width,files.height,original,files.originalType)
      db.exec('COMMIT')
    }catch(err){db.exec('ROLLBACK');throw err}
  }
  const converting=new Map()
  async function serve(id,variant,logged,canOpen){
    const allowed=()=>logged()||(variant!=='original'&&readable(index().get(id)||[],canOpen))
    check(allowed(),'图片不存在',404)
    if(!get('SELECT id FROM image_files WHERE id=?',id)){
      if(!converting.has(id)){
        const img=get('SELECT bytes FROM media WHERE id=?',id)
        check(img,'图片不存在',404)
        converting.set(id,derivatives(img.bytes).then(files=>put(id,'',files,img.bytes,true)).finally(()=>converting.delete(id)))
      }
      await converting.get(id)
      check(allowed(),'图片不存在',404)
    }
    const img=variant==='original'?get('SELECT original AS bytes,originalType AS type FROM image_files WHERE id=?',id)
      :variant==='thumb'?get("SELECT thumb AS bytes,'image/webp' AS type FROM image_files WHERE id=?",id)
      :get('SELECT bytes,type FROM media WHERE id=?',id)
    check(img?.bytes,'图片不存在',404)
    return img
  }
  async function upload(bytes,name,keep,logged){
    const files=await derivatives(bytes)
    check(logged(),'请重新登录',401)
    const id=randomUUID()
    put(id,name,files,keep?bytes:null)
    return list().find(m=>m.id===id)
  }
  function remove(ids){
    db.exec('BEGIN IMMEDIATE')
    try{
      const used=usage()
      for(const id of ids){
        check(!used.has(id),'图片已有引用，取消本次清理，请刷新后重新预览',409)
        check(db.prepare('DELETE FROM media WHERE id=?').run(id).changes===1,'图片列表已变化，请重新预览',409)
      }
      db.exec('COMMIT')
    }catch(err){db.exec('ROLLBACK');throw err}
  }
  return {serve,upload,list,remove}
}
