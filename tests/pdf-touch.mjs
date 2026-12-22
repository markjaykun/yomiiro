import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'
import { pdfButton } from './pdf-selection.mjs'
import { localized } from './ui-matrix.mjs'

await exercise(async ({page,context,root}) => {
  await page.setContent('<p style="font-size:24px">Morning sunlight</p>')
  const buffer = await page.pdf()
  await page.goto(root+'pdf.html')
  await page.setViewportSize({width:820,height:1180})
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
  await page.locator('#file').setInputFiles({name:'touch.pdf',mimeType:'application/pdf',buffer})
  await page.waitForFunction(() => document.activeElement?.id === 'page-heading')
  const span = page.locator('#text span').first()
  const box = await span.boundingBox()
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
    {x:box.x+box.width*.2,y:box.y+box.height*.5},
  ]})
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await page.waitForFunction(() => getSelection().toString() === 'Morning')
  assert.equal(await page.locator('article').count(),0)
  await page.waitForSelector('#page-well > div:not([id])')
  await pdfButton(page,context,localized('Interesting idea','興味深い考え'),true)
  await page.locator('#highlight-paint > div').waitFor()
  assert.match(await page.textContent('article'),/Morning/)
  console.log('PASS touch selection and explicit highlight at tablet width')
})
