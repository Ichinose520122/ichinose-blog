import { DatabaseSync } from 'node:sqlite'
import { mkdirSync,copyFileSync,constants,existsSync } from 'node:fs'
import { resolve,join } from 'node:path'
import {validate} from './model.mjs'
const [from,to]=process.argv.slice(2)
if(!from||!to||existsSync(to))throw Error('用法：node restore.mjs 备份文件 新目录（目录必须不存在）')
const db=new DatabaseSync(resolve(from),{readOnly:true})
try{
  if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('数据库校验失败')
  const state=JSON.parse(db.prepare('SELECT body FROM site WHERE id=1').get().body)
  validate(state,id=>db.prepare('SELECT id FROM media WHERE id=?').get(id))
  if(!db.prepare('SELECT id FROM owner').get())throw Error('未找到管理员记录')
  mkdirSync(to,{mode:0o700})
  copyFileSync(from,join(to,'blog.sqlite'),constants.COPYFILE_EXCL)
  console.log('已恢复到',resolve(to),'，文章',state.posts.length,'篇，项目',state.projects.length,'个')
}finally{db.close()}
