import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'
import { extensionLayoutMatrix, localized, namedAction } from './ui-matrix.mjs'

await exercise(async ({page,root,context}) => {
  const print = await context.newPage()
  await print.setContent('<p>Example</p><p style="break-before:page">Example</p>')
  const file = await print.pdf()
  await print.setContent('<div style="width:80px;height:80px;background:black"></div>')
  const scan = await print.pdf({printBackground:true})
  await print.close()

  await page.goto(root+'pdf.html')
  const load = (buffer,name='secret.pdf') => page.locator('input[type=file]').setInputFiles({name,mimeType:'application/pdf',buffer})
  await load(file)
  await page.waitForSelector('#text div')
  assert.equal(await page.innerText('#text'),'Example')
  const region = page.getByRole('region',{name:/Selectable PDF text|選択可能な PDF/})
  await region.waitFor()
  await page.waitForFunction(() => document.activeElement?.id === 'text')
  assert.equal(await page.getAttribute('#mode-text','aria-pressed'),'true')
  assert.equal(await page.getAttribute('#mode-image','aria-pressed'),'false')
  assert.equal(await page.locator('#capture-panel').isVisible(),true)
  assert.equal(await page.locator('#image-region').isVisible(),false)
  await namedAction(page,'#mode-image','Page image','ページ画像')
  await extensionLayoutMatrix(page)

  await page.setViewportSize({width:320,height:640})
  const overflow320 = await page.evaluate(() => ({
    docOverflow: document.documentElement.scrollWidth > window.innerWidth,
    textOverflow: getComputedStyle(document.getElementById('text')).overflowY,
  }))
  assert.equal(overflow320.docOverflow,false)
  assert.notEqual(overflow320.textOverflow,'auto')
  await page.setViewportSize({width:1280,height:800})

  await page.locator('nav button').last().press('Enter')
  await page.getByText(/Page 2 of 2|2 ページ中 2 ページ/).waitFor()
  await page.waitForFunction(() => document.activeElement?.id === 'text')
  assert.equal(await region.getAttribute('aria-describedby'),'pagePosition')

  await page.click('#mode-image')
  assert.equal(await page.getAttribute('#mode-image','aria-pressed'),'true')
  assert.equal(await page.getAttribute('#mode-text','aria-pressed'),'false')
  assert.equal(await page.evaluate(() => document.activeElement?.id),'mode-image')
  assert.equal(await page.locator('#image-region').isVisible(),true)
  assert.equal(await page.locator('#capture-panel').isVisible(),false)
  assert.equal(await page.locator('#text').isVisible(),false)

  await page.locator('nav button').first().press('Enter')
  await page.getByText(/Page 1 of 2|2 ページ中 1 ページ/).waitFor()
  assert.equal(await page.getAttribute('#mode-image','aria-pressed'),'true')
  await page.waitForFunction(() => document.activeElement?.id === 'image-heading')

  await page.click('#mode-text')
  assert.equal(await page.evaluate(() => document.activeElement?.id),'mode-text')
  assert.equal(await page.locator('#capture-panel').isVisible(),true)

  assert.doesNotMatch(await page.content(),/secret.pdf/)

  await load(scan)
  await page.getByText(/This page has no selectable text|このページには選択できるテキストがありません/).waitFor()
  assert.equal(await page.getAttribute('#mode-image','aria-pressed'),'true')
  assert.equal(await page.isDisabled('#mode-text'),true)
  assert.equal(await page.locator('#capture-panel').isVisible(),false)
  await page.waitForFunction(() => document.activeElement?.id === 'image-heading')

  for (const bad of [Buffer.from('invalid'),Buffer.alloc(8*1024*1024+1)]) {
    await load(bad)
    await page.getByText(localized('Couldn’t open this PDF. Check file size, page count or encryption.',
      'PDF を開けませんでした。ファイルの容量、ページ数、暗号化を確認してください。'),{exact:true}).waitFor()
    assert.equal(await page.locator('iframe, #text div').count(),0)
    assert.equal(await page.evaluate(() => document.activeElement?.id),'file')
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
  await page.getByText(/Couldn’t open this PDF|PDF を開けませんでした/).waitFor({timeout:16000})
  assert.equal(await page.locator('iframe').count(),0)
  console.log('PASS stalled sandbox termination')
  console.log('PASS opt-in PDF modes, navigation, image-only, malformed and oversized file cleanup')
})
