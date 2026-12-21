import {test} from 'node:test'
import assert from 'node:assert/strict'
import {saveLocal,localCopies,removeLocal} from '../admin/recovery.js'

test('offline copies are independent per editor and never include passwords',t=>{
  const store=new Map([['ringo:unsent:corrupt','{'],['unrelated','{}']])
  const storage={
    setItem:(key,value)=>store.set(key,value), getItem:key=>store.get(key),
    removeItem:key=>store.delete(key),key:i=>[...store.keys()][i],
    get length(){return store.size}
  }
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage})
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'localStorage',previous)
    else delete globalThis.localStorage
  })
  const post={title:'草稿',body:'内容',locked:true,articlePass:'secret',password:'secret',pass:'secret'}
  assert.equal(saveLocal('a','post-id',post,'v1','token'),true)
  assert.equal(saveLocal('b','post-id',{...post,body:'另一个窗口'},'v1','token'),true)
  assert.equal(localCopies().length,2)
  assert.ok(!JSON.stringify([...store]).includes('secret'))
  assert.equal(removeLocal('a',0),false)
  assert.equal(localCopies().length,2)
  assert.equal(removeLocal('a',localCopies().find(x=>x.key==='a').time),true)
  assert.equal(localCopies()[0].post.body,'另一个窗口')
  assert.equal(localCopies()[0].version,'token')
  storage.setItem=()=>{throw Error('no space')}
  assert.equal(saveLocal('b','post-id',post,'v2',null),false)
  assert.equal(localCopies()[0].post.body,'另一个窗口')
  assert.ok(store.has('unrelated'))
})
