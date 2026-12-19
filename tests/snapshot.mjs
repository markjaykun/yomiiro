import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'

await exercise(async ({ page, context, root, sink }) => {
  await page.goto(root+'panel.html')
  const site = await context.newPage()
  sink.beginFixtureNavigation()
  await site.goto('https://fixture.invalid/')
  await site.evaluate(() => {
    history.replaceState({},'','/study?q=SECRET#hidden')
    document.title = 'Synthetic example'
    document.body.innerHTML = '<h2>Reading</h2><p>Visible article</p><p hidden>PRIVATE</p><div contenteditable>PRIVATE</div>'
  })
  const snapshot = page.getByRole('button',{name:/Save snapshot|本文を保存/})
  const source = page.getByRole('button',{name:/Save title|タイトルとリンク/})
  await page.locator('#page-tools > summary').click()
  await snapshot.waitFor()
  async function records() {
    return page.evaluate(async () => {
      const db = await new Promise(resolve => {
        const req = indexedDB.open('yomiiro')
        req.onsuccess = () => resolve(req.result)
      })
      return new Promise(resolve => {
        const req = db.transaction('rows').objectStore('rows').getAll()
        req.onsuccess = () => { db.close(); resolve(req.result) }
      })
    })
  }
  page.once('dialog',d => d.dismiss())
  await snapshot.click()
  assert.deepEqual(await records(),[])
  page.on('dialog',d => d.accept())
  for (const b of [snapshot,source]) {
    const old = await b.elementHandle()
    await b.click()
    await page.waitForFunction(node => !node.isConnected,old)
    const rows = await records()
    assert.doesNotMatch(JSON.stringify(rows),/PRIVATE|SECRET|#hidden/)
    const doc = rows.find(r => r.type === 'document')
    assert.equal(doc.link,b === source ? 'https://fixture.invalid/study' : undefined)
    const saved = rows.find(r => r.type === 'snapshot')
    assert.equal(saved.complete,false)
    assert.deepEqual(saved.blocks,[{kind:'heading',text:'Reading'},{kind:'paragraph',text:'Visible article'}])
  }
  const before = await records()
  await site.evaluate(() => document.body.innerHTML = '<p>Example</p>'.repeat(257))
  await page.locator('.swatch').first().click()
  await page.locator('#feedback').filter({hasText:/one paragraph|段落内/}).waitFor()
  if (!await snapshot.isVisible()) await page.locator('#page-tools > summary').click()
  await snapshot.click()
  await page.locator('#feedback').filter({hasText:'256'}).waitFor()
  assert.deepEqual(await records(),before)
  console.log('PASS selection and snapshot guidance without overwriting saved data')
  console.log('PASS separate snapshot and link consent, hidden content and query exclusion')
},true)
