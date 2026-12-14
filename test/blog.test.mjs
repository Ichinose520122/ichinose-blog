import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, validate, markdown } from '../model.mjs'
import { render } from '../render.mjs'

test('initial public blog and pages render',()=>{
  validate(structuredClone(initial))
  for(const url of ['/','/about.html','/archive.html','/projects.html',...initial.posts.map(p=>'/'+p.slug+'.html')]){
    assert.ok(render(url,initial).includes('林檎手记'))
  }
})
test('unpublished content stays out of the site and search data',()=>{
  const data=structuredClone(initial)
  for(const status of ['draft','trash','scheduled']){
    Object.assign(data.posts[0],{title:'unpublished marker',status,publishAt:'2099-01-01T00:00'})
    assert.equal(render('/'+data.posts[0].slug+'.html',data),null)
    for(const url of ['/','/archive.html','/projects.html'])assert.ok(!render(url,data).includes('unpublished marker'))
  }
})
test('Markdown escapes raw markup and renders formatted text',()=>{
  assert.equal(markdown('<script>example</script>').includes('<script>'),false)
  assert.ok(markdown('**text**').includes('<strong>text</strong>'))
})
