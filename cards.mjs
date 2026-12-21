import sharp from 'sharp'
import {fileURLToPath} from 'node:url'
import {builtin} from './model.mjs'
import {xml} from './publication.mjs'

const asset=url=>fileURLToPath(new URL('.'+url,import.meta.url))
const clusters=new Intl.Segmenter('zh-CN',{granularity:'grapheme'})
function lines(value,limit,count){
  const rows=['']
  let width=0
  for(const {segment} of clusters.segment(value.trim().replace(/\s+/g,' '))){
    const units=/^[a-z0-9 .,:/-]$/.test(segment) ? 0.68 : 1
    if(width+units>limit){
      if(rows.length===count){rows[count-1]+='…';break}
      rows.push('')
      width=0
    }
    rows[rows.length-1]+=segment
    width+=units
  }
  return rows.map(xml)
}

async function draw(s,post){
  const illustration=[post.cover,s.banner].find(x=>builtin.includes(x)&&x.endsWith('.webp'))||builtin[0]
  const title=lines(post.title,15,3)
  const text=(x,y,size,content,weight=400,color='#173554')=>
    `<text x="${x}" y="${y}" font-weight="${weight}" font-size="${size}" fill="${color}">${content}</text>`
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <defs><linearGradient id="mist"><stop stop-color="#f5fbff"/><stop offset=".48" stop-color="#f5fbff" stop-opacity=".96"/><stop offset="1" stop-color="#f5fbff" stop-opacity=".15"/></linearGradient></defs>
    <rect width="1200" height="630" fill="url(#mist)"/>
    <g font-family="Microsoft YaHei, WenQuanYi Zen Hei, Noto Sans CJK SC, sans-serif">
      ${text(137,105,34,lines(s.site,22,1)[0],700)}
      <rect x="78" y="168" width="54" height="5" rx="2.5" fill="${s.accent}"/>
      ${title.map((line,i)=>text(74,317+(i-(title.length-1)/2)*84,63,line,700)).join('')}
      ${text(78,505,29,lines(post.category,16,1)[0]+'   ·   '+xml(post.date),500,'#315877')}
      ${text(78,560,25,lines(s.name,24,1)[0],400,'#456681')}
    </g></svg>`
  const apple=await sharp(asset('/assets/apple.svg')).resize(46,46).png().toBuffer()
  return sharp(asset(illustration)).resize(1200,630).composite([{input:Buffer.from(svg)},{input:apple,left:76,top:65}]).jpeg({quality:88}).toBuffer()
}

// Cache only the rendered bytes. The route checks publication status on every request.
const recent=new Map()
export function shareCard(settings,post){
  const key=JSON.stringify([settings.site,settings.name,settings.accent,settings.banner,post.cover,post.title,post.category,post.date])
  if(!recent.has(key)){
    if(recent.size>=24)recent.delete(recent.keys().next().value)
    recent.set(key,draw(settings,post).catch(error=>{recent.delete(key);throw error}))
  }
  return recent.get(key)
}
