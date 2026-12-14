import { libraryTest,canary } from './library-context.mjs'
import assert from 'node:assert/strict'
await libraryTest(async page => {
  await page.click('#nav-queue')
  assert.equal(await page.locator('article.mark').count(),1)
  assert.equal(await page.textContent('.note'),canary)
  assert.equal(await page.locator('img').count(),0)
  await page.locator('#filters select[multiple]').selectOption([{index:0},{index:1}])
  await page.fill('input[type=search]','PRIVATE NOTE')
  assert.equal(await page.locator('article.mark').count(),1)
  await page.fill('input[type=search]','unknown')
  assert.equal(await page.locator('article.mark').count(),0)
  await page.click('#nav-marks')
  await page.fill('input[type=search]','例')
  assert.equal(await page.locator('article.mark').count(),1)
  await page.click('#nav-understood')
  assert.equal(await page.locator('article.mark').count(),0)
  console.log('PASS library opening, inert notes, Japanese search, filters and deduplication')
})
