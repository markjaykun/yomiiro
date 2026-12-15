import assert from 'node:assert/strict'
import { exercise } from './safety-context.mjs'

await exercise(async ({page,root,context}) => {
  const print = await context.newPage()
  await print.setContent('<a href="https://example.invalid/never">Example link</a>')
  const linked = await print.pdf()
  assert.ok(linked.includes(Buffer.from('example.invalid/never')))
  await print.setContent('<div style="width:80px;height:80px;background:black"></div>')
  const scan = await print.pdf({printBackground:true})
  await print.close()
  await context.setOffline(true)
  await page.goto(root+'pdf.html')
  const count = context.pages().length
  const open = buffer => page.locator('input[type=file]').setInputFiles({
    name:'private.pdf',mimeType:'application/pdf',buffer,
  })
  await open(linked)
  const linkText = page.locator('#text > span').getByText('Example link',{exact:true})
  await linkText.click()
  assert.equal(await page.locator('a,iframe,form,object,embed').count(),0)
  assert.equal(context.pages().length,count)
  assert.equal(page.url(),root+'pdf.html')
  await open(scan)
  await page.getByText(/This page has no selectable text|このページには選択できるテキストがありません/).waitFor()
  assert.equal(await page.locator('#text').textContent(),'')
  assert.equal(await page.evaluate(() => CSS.highlights.size),0)
  await page.reload()
  assert.equal(await page.locator('iframe,article,.swatch').count(),0)
  console.log('PASS offline PDF link inactivity, image-only fallback and reload')
},false,true)
