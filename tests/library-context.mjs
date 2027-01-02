import { exercise } from './safety-context.mjs'
import { sample,fixture,password,key } from './portable.mjs'
import { randomBytes } from 'node:crypto'

export const canary = 'Private note <img src="https://fixture.invalid/leak">'
export function libraryTest(test,fixtureRows = () => {}) {
  return exercise(async ({page,root,context}) => {
    const rows = sample()
    rows[0].link = 'https://fixture.invalid/source'
    rows[4].text = canary
    rows.push({...rows[7],id:key(12),name:'Nested',parent:key(8)},
      {...rows[8],id:key(13),collection:key(12)})
    fixtureRows(rows)
    await page.goto(root+'recovery.html')
    await page.setInputFiles('#file',{ name:'fixture.yomiiro',mimeType:'application/octet-stream',
      buffer:fixture(randomBytes(28).toString('hex'),rows) })
    await page.fill('#unlock',password)
    await page.click('#inspect')
    await page.click('#apply')
    await page.waitForFunction(n => document.querySelector('#records').options.length === n,
      rows.filter(row => row.type !== 'segment').length)
    await page.goto(root+'access.html')
    const [view] = await Promise.all([context.waitForEvent('page'),page.locator('#footer button').first().click()])
    await view.waitForURL(root+'library.html')
    await view.waitForSelector('article')
    await test(view,context,page)
  },false,true)
}
