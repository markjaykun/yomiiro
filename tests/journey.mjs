import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'

await exercise(async ({ page, root, context, sink }) => {
  await page.goto(root+'panel.html')
  const site = await context.newPage()
  sink.beginFixtureNavigation()
  await site.route('https://fixture.invalid/',r => r.fulfill({ contentType:'text/html',
    body:'<p style="margin-top:1700px">New <b>language</b> here.</p><p style="height:1100px">Other</p>' }))
  await site.goto('https://fixture.invalid/')
  await page.waitForSelector('.swatch')
  await site.evaluate(() => {
    const text = document.querySelector('b').firstChild
    getSelection().setBaseAndExtent(text,0,text,8)
  })
  await page.locator('.swatch').first().click()
  await page.waitForSelector('article')
  await site.evaluate(() => { getSelection().removeAllRanges(); scrollTo(0,0) })
  const open = async () => {
    const [library] = await Promise.all([context.waitForEvent('page'),page.evaluate(async () => {
      const [source] = await chrome.tabs.query({ active:true,currentWindow:true })
      await chrome.tabs.create({ url:'library.html', openerTabId:source.id })
    })])
    await library.locator('#views summary').click()
    return library
  }
  const library = await open()
  await library.click('#nav-current')
  await library.waitForSelector('article.mark')
  await library.click('#export')
  await library.locator('dialog select').first().selectOption('current')
  await library.click('#preview')
  assert.match(await library.textContent('pre'),/language/)
  await library.keyboard.press('Escape')
  await library.click('article.mark button')
  await site.waitForFunction(() => scrollY > 0 && CSS.highlights.size === 1)
  await site.evaluate(() => document.querySelector('b').textContent = 'different')
  await page.waitForSelector('.missing')
  const detached = await open()
  await detached.click('#nav-detached')
  await detached.waitForSelector('article.mark')
  assert.equal(await detached.textContent('blockquote'),'language')
  console.log('PASS current document export, jump in granted tab and detached queue')
},true,true)
