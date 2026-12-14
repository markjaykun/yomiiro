import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'

await exercise(async ({page,root,context}) => {
  const print = await context.newPage()
  await print.setContent('<p>Example</p><p style="break-before:page">Example</p>')
  const file = await print.pdf()
  await page.goto(root+'pdf.html')
  const load = (buffer,name='secret.pdf') => page.locator('input[type=file]').setInputFiles({name,mimeType:'application/pdf',buffer})
  await load(file)
  await page.waitForSelector('#text div')
  assert.equal(await page.innerText('#text'),'Example')
  const region = page.getByRole('region',{name:/Selectable PDF text|選択可能な PDF/})
  await region.waitFor()
  await page.waitForFunction(() => document.activeElement?.id === 'text')
  await page.locator('nav button').last().press('Enter')
  await page.getByText('2 / 2').waitFor()
  await page.waitForFunction(() => document.activeElement?.id === 'text')
  assert.equal(await region.getAttribute('aria-describedby'),'pagePosition')
  assert.doesNotMatch(await page.content(),/secret.pdf/)
  for (const bad of [Buffer.from('invalid'),Buffer.alloc(8*1024*1024+1)]) {
    await load(bad)
    await page.getByText(/Cannot read|読み込めません/).waitFor()
    assert.equal(await page.locator('iframe, #text div').count(),0)
  }
  await page.evaluate(() => {
    const Channel = MessageChannel
    window.MessageChannel = class {
      port1 = new Channel().port1
      port2 = new Channel().port2
    }
  })
  await load(file)
  await page.waitForSelector('iframe',{state:'attached'})
  await page.getByText(/Cannot read|読み込めません/).waitFor({timeout:16000})
  assert.equal(await page.locator('iframe').count(),0)
  console.log('PASS stalled sandbox termination')
  console.log('PASS opt-in PDF navigation, malformed and oversized file cleanup')
})
