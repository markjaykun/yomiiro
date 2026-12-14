import assert from 'node:assert/strict'
import { exerciseRestarts } from './safety-context.mjs'

const canary = 'Synthetic restart note 42'
async function open({context,page,root},path) {
  await context.setOffline(true)
  await page.goto(root+path+'.html')
  if (path === 'library') await page.waitForSelector('#new-note')
  else await page.waitForSelector('#tools:not([disabled])')
  return page
}

async function tabTo(page,selector) {
  for (let i=0;i<50;i++) {
    if (await page.evaluate(s => document.activeElement?.matches(s),selector)) return
    await page.keyboard.press('Tab')
  }
  assert.fail('Unreachable via Tab: '+selector)
}

await exerciseRestarts(async session => {
  const page = await open(session,'library')
  await tabTo(page,'#new-note')
  await page.keyboard.press('Enter')
  await page.waitForSelector('dialog textarea:focus')
  await page.keyboard.type(canary)
  await page.keyboard.press('Tab')
  assert.ok(await page.getByRole('button',{name:/Save locally|ローカルに保存/})
    .evaluate(node => node === document.activeElement))
  await page.keyboard.press('Enter')
  await page.waitForSelector('#new-note:focus')
  await page.getByText(canary,{exact:true}).waitFor()
},async session => {
  const page = await open(session,'library')
  await page.getByText(canary,{exact:true}).waitFor()
  await open(session,'recovery')
  await tabTo(page,'#danger-zone summary')
  await page.keyboard.press('Enter')
  await tabTo(page,'#clear')
  await page.keyboard.press('Enter')
  await page.waitForSelector('#confirm-dialog[open]')
  assert.equal(await page.evaluate(() => document.activeElement?.id),'confirm-cancel')
  await page.keyboard.press('Tab')
  assert.equal(await page.evaluate(() => document.activeElement?.id),'confirm-accept')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => !document.querySelector('#tools').disabled &&
    document.querySelector('#records').options.length === 0)
},async session => {
  const page = await open(session,'library')
  assert.equal(await page.locator('article').count(),0)
  assert.ok(!(await page.content()).includes(canary))
  await open(session,'recovery')
  assert.equal(await page.locator('#records option').count(),0)
})
console.log('PASS keyboard-only creation, offline browser restart, erase and second restart')
