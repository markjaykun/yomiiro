import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'

await exercise(async ({page,root}) => {
  await page.goto(root+'library.html')
  const create = page.getByRole('button',{name:/New document note|新しい文書メモ/})
  const text = 'Example <img src="https://fixture.invalid/private"> 読み色'
  await create.click()
  await page.fill('dialog textarea',text)
  await page.keyboard.press('Escape')
  assert.equal(await create.evaluate(node => document.activeElement === node),true)
  await page.reload()
  await create.click()
  assert.equal(await page.locator('article').count(),0)
  await page.fill('dialog textarea',text)
  await page.locator('dialog button').first().press('Enter')
  await page.waitForSelector('article')
  await page.waitForFunction(() => document.activeElement?.id === 'new-note')
  assert.equal(await page.locator('article p').last().innerText(),text)
  assert.equal(await page.locator('img').count(),0)
  page.once('dialog',d => d.accept())
  await page.getByRole('button',{name:/Delete note|メモを削除/}).click()
  await page.getByText(text).waitFor({state:'detached'})
  console.log('PASS no-grant manual notes, cancellation, inert text and deletion')
},false,true)
