import assert from 'node:assert/strict'
import { libraryTest } from './library-context.mjs'
import { key } from './portable.mjs'
import { localized } from './ui-matrix.mjs'

await libraryTest(async page => {
  const preview = async () => {
    await page.getByRole('button',{name:localized('Preview exact text','書き出す文章を確認')}).click()
    const text = await page.locator('dialog pre').textContent()
    assert.doesNotMatch(text,/Excluded|canary|fixture.invalid|Private note/)
    await page.keyboard.press('Escape')
    return text
  }
  await page.click('#nav-docs')
  await page.locator('#filter-panel summary').click()
  await page.locator('#collection-'+key(8)).check()
  await page.fill('#library-search','例')
  await page.click('#ask-matches')
  const all = await preview()
  assert.equal(all.match(/例 📚/g)?.length,1)
  assert.equal(all.match(/例 🌙/g)?.length,1)
  await page.locator('#collection-'+key(12)).check()
  await page.click('#ask-matches')
  assert.equal(await preview(),all)
  const cards = page.locator('article.document-card')
  const second = cards.filter({hasText:'Moon'})
  await second.getByRole('button',{name:/Ask about document matches|文書の該当ハイライト/}).click()
  const one = await preview()
  assert.match(one,/例 🌙/)
  assert.doesNotMatch(one,/例 📚/)
  const boxes = cards.locator('input[type=checkbox]')
  assert.equal(await boxes.count(),2)
  await boxes.first().check()
  await boxes.last().check()
  const modifier = await page.evaluate(() => navigator.platform.startsWith('Mac') ? 'Meta' : 'Control')
  await boxes.last().press(modifier+'+Enter')
  assert.equal(await preview(),all)
}, rows => {
  rows.push({...rows[0],id:key(20),identity:'b'.repeat(64),title:'Moon'},
    {...rows[8],id:key(21),collection:key(12),document:key(20)},
    {...rows[2],id:key(22),document:key(20)},
    {...rows[3],id:key(23),highlight:key(22),quote:'例 🌙'},
    {...rows[2],id:key(24),document:key(20)},
    {...rows[3],id:key(25),highlight:key(24),quote:'Excluded',start:10,end:18})
})
