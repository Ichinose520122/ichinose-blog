import {Editor} from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import {TableKit} from '@tiptap/extension-table'
import {TaskItem,TaskList} from '@tiptap/extension-list'
import {Markdown} from '@tiptap/markdown'
export {diffLines} from 'diff'

export function richEditor(element,markdown,update,upload){
  const editor=new Editor({
    element,
    extensions:[
      StarterKit.configure({link:{openOnClick:false,autolink:false},underline:false}),
      Image.configure({inline:true}),TableKit,TaskList,TaskItem.configure({nested:true}),
      Markdown.configure({markedOptions:{gfm:true,breaks:true}})
    ],
    content:markdown,contentType:'markdown',
    editorProps:{
      attributes:{'aria-label':'可视化正文',role:'textbox','aria-multiline':'true'},
      handlePaste(view,event){
        if(!event.clipboardData.files.length)return false
        event.preventDefault()
        upload([...event.clipboardData.files])
        return true
      },
      handleDrop(view,event){
        if(!event.dataTransfer.files.length)return false
        event.preventDefault()
        upload([...event.dataTransfer.files])
        return true
      }
    },
    onUpdate:({editor})=>update(editor.getMarkdown())
  })
  const commands={
    Bold:c=>c.toggleBold(),Italic:c=>c.toggleItalic(),Heading2:c=>c.toggleHeading({level:2}),
    Quote:c=>c.toggleBlockquote(),List:c=>c.toggleBulletList(),ListOrdered:c=>c.toggleOrderedList(),
    Code:c=>c.toggleCodeBlock(),task:c=>c.toggleTaskList(),table:c=>c.insertTable({rows:3,cols:2}),
    Link:c=>{
      const href=prompt('链接地址',editor.getAttributes('link').href||'https://')
      if(href===null)return c
      if(!href)return c.extendMarkRange('link').unsetLink()
      if(!/^(https?:\/\/|\/(?!\/)|#)/i.test(href))throw Error('请输入完整网址或以 / 开头的站内地址')
      if(editor.state.selection.empty&&!editor.isActive('link'))return c.insertContent({type:'text',text:href,marks:[{type:'link',attrs:{href}}]})
      return c.extendMarkRange('link').setLink({href})
    }
  }
  return {
    command:key=>commands[key](editor.chain().focus()).run(),
    image:src=>editor.chain().focus().setImage({src,alt:'图片'}).run(),
    destroy:()=>editor.destroy()
  }
}
