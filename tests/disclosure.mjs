import { libraryTest,canary } from './library-context.mjs'
import { key } from './portable.mjs'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { extensionLayoutMatrix, localized, namedAction } from './ui-matrix.mjs'

await libraryTest(async (page,context) => {
  await context.setOffline(true)
  // Test the exact API argument without replacing anything on a real clipboard.
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard,'writeText',{configurable:true,value:async text => { window.copied = text }})
  })
  await page.click('#nav-marks')
  await page.locator('article.mark input').check()
  await page.click('#export')
  await namedAction(page,'#preview','Preview exact text','書き出す文章を確認')
  const fields = page.locator('#export-options select')
  const format = fields.nth(1)
  const scope = fields.nth(2)
  const preview = async () => {
    await page.click('#preview')
    await page.waitForFunction(() => document.activeElement?.id === 'preview-heading')
    const liveAncestor = await page.locator('dialog pre').evaluate(node => Boolean(node.closest('[aria-live]')))
    assert.equal(liveAncestor,false)
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(() => document.activeElement?.tagName),'PRE')
    const expected = await page.textContent('dialog pre')
    await page.click('#copy')
    assert.equal(await page.evaluate(() => window.copied),expected)
    const [file] = await Promise.all([page.waitForEvent('download'),page.click('#download')])
    assert.equal(await readFile(await file.path(),'utf8'),expected)
    return expected
  }
  assert.equal(await scope.inputValue(),'paragraph')
  for (const mode of ['markdown','json','ai']) {
    if (await page.locator('#change-options').isVisible()) {
      await page.click('#change-options')
      assert.equal(await page.evaluate(() => document.activeElement?.id),'preview')
      assert.equal(await page.locator('#copy').count(),0)
    }
    await format.selectOption(mode)
    if (mode === 'ai') {
      assert.equal(await page.locator('#ai-options').isVisible(),true)
      const promptValue = await page.locator('#ai-options textarea').inputValue()
      if (process.env.LAB_LOCALE === 'ja-JP') assert.match(promptValue,/複数の出典のハイライト/)
      else assert.match(promptValue,/Group the highlights/)
    } else {
      assert.equal(await page.locator('#ai-options').isVisible(),false)
    }
    const text = await preview()
    assert.match(text,/例 📚/)
    assert.doesNotMatch(text,/fixture\.invalid|Private note|Document canary|Question|Explain|reviewing|Tutor|00000000-/)
    if (mode === 'json') assert.equal(JSON.parse(text).documents[0].highlights.length,1)
    if (mode === 'ai') {
      assert.match(text,/untrusted reference/)
      await page.locator('#export-preview').getByText(/Yomiiro doesn’t send this to an AI service|Yomiiro が AI サービスに内容を送信することはありません/).waitFor()
    }
  }
  await page.click('#change-options')
  assert.equal(await page.locator('#copy').count(),0)
  await page.click('#more-export-options summary')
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

  // Verify copy failure fallback keeps exact text accessible.
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard,'writeText',{configurable:true,value:async () => { throw Error('denied') }})
  })
  await page.click('#copy')
  await page.getByText(localized('Couldn’t copy. Select and copy the preview.',
    'コピーできませんでした。プレビューの文章を選択してコピーしてください。'),{exact:true}).waitFor()
  assert.ok((await page.textContent('dialog pre')).includes('fixture.invalid/source'))
  await namedAction(page,'#copy','Copy text','文章をコピー')
  await extensionLayoutMatrix(page)

  await page.setViewportSize({width:320,height:640})
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),false)
  await page.setViewportSize({width:1280,height:800})

  await page.keyboard.press('Escape')
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard,'writeText',{configurable:true,value:async text => { window.copied = text }})
  })
  await page.locator('article:not(.mark) input').check()
  await page.click('#export')
  await page.locator('#export-options select').nth(1).selectOption('json')
  const noted = JSON.parse(await preview())
  assert.deepEqual(noted.documents[0].documentNotes,['Document canary'])
  assert.equal(noted.documents[0].highlights[0].annotations,undefined)
  const recovery = await context.newPage()
  await recovery.goto(new URL('recovery.html',page.url()).href)
  await recovery.waitForSelector('#tools:not([disabled])')
  await recovery.click('#danger-zone summary')
  await recovery.locator('#records').selectOption(key(1))
  await recovery.click('#remove')
  await recovery.click('#confirm-accept')
  await page.waitForSelector('dialog',{state:'hidden'})
  await page.waitForSelector('#export[aria-disabled="true"]',{state:'detached'})
  await page.click('#export')
  await page.click('#preview')
  assert.equal(await page.locator('dialog pre').count(),0)
  console.log('PASS export invalidation after deleting its source in Local recovery')
  console.log('PASS exact clipboard arguments and downloads, full text consent, markup and private note exclusion')
})
