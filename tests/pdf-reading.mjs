import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'

await exercise(async ({page,root,context}) => {
  const print = await context.newPage()
  await print.setContent('<p>Example</p><p style="break-before:page">Example</p>')
  const file = await print.pdf()
  await page.goto(root+'pdf.html')
  const load = async (buffer,name) => {
    await page.locator('input[type=file]').setInputFiles({name,mimeType:'application/pdf',buffer})
    await page.waitForSelector('.swatch')
  }
  await load(file,'private.pdf')
  for (let i=0;i<2;i++) {
    assert.equal(await page.locator('article').count(),0)
    await page.evaluate(() => {
      const node = document.querySelector('#text div').firstChild
      getSelection().setBaseAndExtent(node,0,node,7)
    })
    await page.locator('.swatch').nth(i).click()
    await page.waitForSelector('article')
    assert.equal(await page.evaluate(() => CSS.highlights.size),1)
    if (!i) {
      await page.locator('article textarea').first().fill('Question?')
      await page.locator('article textarea + div button').first().click()
      await page.waitForFunction(() => document.querySelectorAll('article textarea').length === 2)
      await page.locator('nav button').last().click()
      await page.waitForSelector('.swatch')
    }
  }
  await load(file,'renamed.pdf')
  assert.equal(await page.locator('article textarea').first().inputValue(),'Question?')
  assert.equal(await page.evaluate(() => CSS.highlights.size),1)
  await load(Buffer.concat([file,Buffer.from('\n% changed')]),'renamed.pdf')
  assert.equal(await page.locator('article').count(),0)
  console.log('PASS PDF page separation, repeated quotes, notes, renamed and changed bytes')
},false,true)
