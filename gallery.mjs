// Only contact the owner's public gallery. Never fetch a URL supplied by a visitor.
const origin='https://roco.nekopara.cc'
let cache=[], expires=0, pending
export function photoList(images){
  return images.filter(item=>typeof item?.id==='string'&&/^[a-f0-9-]{36}$/i.test(item.id))
    .slice(0,24).map(({id,title,categoryName})=>({
      src:origin+'/gallery/'+id+'?variant=thumbnail',
      href:origin+'/?photo='+id,
      label:String(title||categoryName||'小洛克的冒险').slice(0,90)
    }))
}
export async function gallery(){
  if(Date.now()<expires)return cache
  if(!pending)pending=(async()=>{
    try{
      const res=await fetch(origin+'/api/gallery?page=1&limit=24&view=items',
        {signal:AbortSignal.timeout(5000),redirect:'error'})
      if(!res.ok)throw Error('gallery unavailable')
      const result=await res.json()
      if(!Array.isArray(result.images))throw Error('invalid gallery')
      cache=photoList(result.images)
      expires=Date.now()+300000
    }catch{
      // Keep the last successful list during a transient connection failure.
      expires=Date.now()+60000
    }finally{pending=null}
    return cache
  })()
  return pending
}
