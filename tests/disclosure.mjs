import { libraryTest,canary } from './library-context.mjs'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

await libraryTest(async (page,context) => {
  await context.setOffline(true)
  // Test the exact API argument without replacing anything on a real clipboard.
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard,'writeText',{value:async text => { window.copied = text }})
  })
  await page.click('#nav-marks')
  await page.locator('article.mark input').check()
  await page.click('#export')
  const fields = page.locator('dialog select')
  const format = fields.nth(1)
  const scope = fields.nth(2)
  const preview = async () => {
    await page.click('#preview')
    const expected = await page.textContent('dialog pre')
    await page.click('#copy')
    assert.equal(await page.evaluate(() => window.copied),expected)
    const [file] = await Promise.all([page.waitForEvent('download'),page.click('#download')])
    assert.equal(await readFile(await file.path(),'utf8'),expected)
    return expected
  }
  assert.equal(await scope.inputValue(),'paragraph')
  for (const mode of ['markdown','json','ai']) {
    await format.selectOption(mode)
    const text = await preview()
    assert.match(text,/例 📚/)
    assert.doesNotMatch(text,/fixture\.invalid|Private note|Document canary|Question|Explain|reviewing|Tutor|00000000-/)
    if (mode === 'json') assert.equal(JSON.parse(text).documents[0].highlights.length,1)
    if (mode === 'ai') assert.match(text,/untrusted reference/)
  }
  await page.check('#include-annotations')
  assert.equal(await page.locator('#copy').count(),0)
  await format.selectOption('json')
  await page.check('#include-url')
  await scope.selectOption('full')
  page.once('dialog',d => d.dismiss())
  await page.click('#preview')
  assert.equal(await page.locator('pre').count(),0)
  page.once('dialog',d => d.accept())
  const data = JSON.parse(await preview())
  assert.equal(data.documents[0].url,'https://fixture.invalid/source')
  assert.deepEqual(data.documents[0].highlights[0].annotations,[canary])
  assert.deepEqual(data.documents[0].highlights[0].passages[0].range,{block:0,start:0,end:4})
  assert.equal(data.documents[0].documentNotes,undefined)
  assert.equal(await page.locator('img').count(),0)
  await page.keyboard.press('Escape')
  await page.locator('article:not(.mark) input').check()
  await page.click('#export')
  await page.locator('dialog select').nth(1).selectOption('json')
  const noted = JSON.parse(await preview())
  assert.deepEqual(noted.documents[0].documentNotes,['Document canary'])
  assert.equal(noted.documents[0].highlights[0].annotations,undefined)
  console.log('PASS exact clipboard arguments and downloads, full text consent, markup and private note exclusion')
})
