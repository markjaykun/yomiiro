import assert from 'node:assert/strict'
import { exercise } from './safety-context.mjs'

await exercise(async ({ page, context, root, sink }) => {
  await page.goto(root+'panel.html')
  const action = await context.newPage()
  await action.goto(root+'access.html')
  const site = await context.newPage()
  sink.beginFixtureNavigation()
  await site.goto('https://fixture.invalid/')
  await action.click('#footer button:first-child')
  await page.waitForFunction(() => chrome.extension.getViews().some(v =>
    v !== window && v.location.pathname === '/panel.html' && v.document.querySelector('h1')?.textContent === 'fixture.invalid'))
  const editor = page.locator('details')
  await editor.locator('summary').click()
  const fields = editor.locator('input')
  await fields.nth(0).fill('Local 紅')
  await fields.nth(2).fill('#ab3412')
  await fields.nth(3).fill('k')
  await fields.nth(4).fill('1')
  await editor.locator('textarea').last().fill('Never send this')
  await editor.locator('button').first().click()
  await page.waitForFunction(() => document.querySelector('.swatch')?.textContent.includes('Local 紅'))
  await site.evaluate(() => {
    const text = document.querySelector('p').firstChild
    getSelection().setBaseAndExtent(text,0,text,5)
  })
  await site.keyboard.press('Shift+ArrowRight')
  await site.keyboard.press('k')
  await page.waitForSelector('article')
  assert.doesNotMatch(await site.content(),/Local 紅|Never send this/)
  await editor.locator('summary').click()
  await editor.locator('select').first().selectOption({index:1})
  const remove = editor.locator('button').nth(1)
  assert.equal(await remove.isDisabled(),true)
  await editor.locator('select').last().selectOption({index:1})
  const confirmations = []
  page.on('dialog', d => { confirmations.push(d.message()); return d.accept() })
  await remove.click()
  await page.waitForFunction(() => document.querySelectorAll('.swatch').length === 6)
  assert.match(confirmations[0],/1/)
  assert.equal(await page.locator('article select').last().inputValue(),'unreviewed')
  console.log('PASS native panel, custom shortcut, affected count and mandatory reassignment')
},true)
