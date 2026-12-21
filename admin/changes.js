// Shared by the editor and the server so pending drafts follow bulk edits.
export function applyChange(item,{field,from,to}){
  if(field==='tags'){
    if(typeof item.tags!=='string')return false
    const tags=item.tags.split(/[,，]/).map(t=>t.trim())
    if(!tags.includes(from))return false
    item.tags=[...new Set(tags.map(t=>t===from?to:t).filter(Boolean))].join(', ')
  }else{
    if(item[field]!==from)return false
    item[field]=to
  }
  return true
}
