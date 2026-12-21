import {esc,live,nowCN} from './model.mjs'

export const xml=value=>esc(String(value??'').toWellFormed().replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,''))
const declaration='<?xml version="1.0" encoding="UTF-8"?>\n'
export const listed=p=>!p.locked&&live(p)&&p.publishAt<=nowCN()

export function rss({settings:s,posts},origin){
  const items=posts.filter(listed).sort((a,b)=>b.publishAt.localeCompare(a.publishAt)).slice(0,30)
  return declaration+`<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>${xml(s.site)}</title><link>${xml(origin)}/</link>
<description>${xml(s.tagline||s.site)}</description><language>zh-CN</language>
<atom:link href="${xml(origin)}/rss.xml" rel="self" type="application/rss+xml"/>
${items.map(p=>{
    const href=xml(origin+'/'+p.slug+'.html')
    return `<item><title>${xml(p.title)}</title><link>${href}</link><guid>${href}</guid>
<category>${xml(p.category)}</category><description>${xml(p.intro)}</description>
<pubDate>${new Date(p.publishAt+'+08:00').toUTCString()}</pubDate></item>`
  }).join('\n')}
</channel></rss>`
}
export function sitemap({settings:s,posts},origin){
  const paths=['/','/archive.html','/projects.html','/about.html']
  if(s.showNotes)paths.push('/notes')
  if(s.guestbook)paths.push('/guestbook')
  if(s.showRecentComments)paths.push('/comments')
  for(const post of posts)if(listed(post))paths.push('/'+post.slug+'.html')
  return declaration+'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
    paths.map(path=>'<url><loc>'+xml(origin+path)+'</loc></url>').join('\n')+'\n</urlset>'
}
