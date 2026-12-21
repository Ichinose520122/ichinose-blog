// Only unacknowledged edits live here. Each editing window owns a separate key.
const prefix='ringo:unsent:'
const safeId=id=>typeof id==='string'&&/^[a-z0-9-]{1,100}$/.test(id)
export function saveLocal(key,id,post,base,version){
  try{
    const {password,articlePass,pass,...fields}=post
    localStorage.setItem(prefix+key,JSON.stringify({id,post:fields,base,version,time:Date.now()}))
    return true
  }catch{return false}
}
export function removeLocal(key,expectedTime){
  try{
    const name=prefix+key
    // A second window may have continued editing after this copy was opened.
    if(expectedTime!==undefined&&JSON.parse(localStorage.getItem(name))?.time!==expectedTime)return false
    localStorage.removeItem(name)
    return true
  }catch{return false}
}
export function localCopies(){
  const copies=[]
  try{
    for(let i=0;i<localStorage.length;i++){
      const name=localStorage.key(i)
      if(!name?.startsWith(prefix))continue
      try{
        const key=name.slice(prefix.length)
        const item=JSON.parse(localStorage.getItem(name))
        if(safeId(key)&&safeId(item.id)&&typeof item.post?.body==='string'&&typeof item.post.title==='string'&&Number.isFinite(item.time))
          copies.push({...item,key})
      }catch{}
    }
  }catch{}
  return copies.sort((a,b)=>b.time-a.time)
}
