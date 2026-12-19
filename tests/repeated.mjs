import assert from 'node:assert/strict'
import { exercise } from './safety-context.mjs'

for (const grow of [false,true]) await exercise(async ({page,context,root,sink}) => {
  await page.goto(root + 'panel.html')
  const site = await context.newPage()
  sink.beginFixtureNavigation()
  const original = '<p>Study documentation examples.</p><p>Lire la documentation ici.</p>' +
    '<p>同じ言葉です。</p><p>同じ言葉です。</p>'
  let body = original
  await site.route('https://fixture.invalid/',r => r.fulfill({contentType:'text/html; charset=utf-8',body}))
  await site.goto('https://fixture.invalid/')
  const choose = async (index,word,tag,total) => {
    await page.waitForSelector('.swatch')
    await site.evaluate(([i,quote]) => {
      const node = document.querySelectorAll('p')[i].firstChild
      const start = node.data.indexOf(quote)
      getSelection().setBaseAndExtent(node,start,node,start+quote.length)
    },[index,word])
    await page.locator('.swatch').nth(tag-1).click()
    await page.waitForFunction(n => document.querySelectorAll('article').length === n,total)
    await site.waitForFunction(n => CSS.highlights.size === n,total)
  }
  const painted = () => site.evaluate(() => {
    const paragraphs = [...document.querySelectorAll('p')]
    const rules = document.adoptedStyleSheets.flatMap(sheet => [...sheet.cssRules])
    return [...CSS.highlights].map(([name,mark]) => {
      const [range] = mark
      const rule = rules.find(r => r.selectorText === '::highlight(' + name + ')')
      return [paragraphs.indexOf(range.startContainer.parentElement),range.startOffset,
        range.toString(),rule.style.backgroundColor]
    }).sort((a,b) => a[0]-b[0])
  })
  await choose(0,'documentation',2,1)
  await choose(3,'言葉',4,2)
  const initial = await painted()
  assert.deepEqual(initial.map(row => row.slice(0,3)),[[0,6,'documentation'],[3,2,'言葉']])
  assert.match(initial[0][3],/255, 134, 134/)
  assert.match(initial[1][3],/255, 219, 102/)
  await choose(2,'言葉',2,3)
  const all = await painted()
  assert.deepEqual(all,[initial[0],[2,2,'言葉',initial[0][3]],initial[1]])
  await site.reload()
  await site.waitForFunction(() => CSS.highlights.size === 3)
  assert.deepEqual(await painted(),all)
  if (grow) {
    // A short page grows into a long article. Existing marks must survive,
    // including both identical passages with different colors.
    body = original + '<p>Same phrase.</p>'.repeat(934)
    await site.reload()
    await site.waitForFunction(() => CSS.highlights.size === 3)
    assert.deepEqual(await painted(),all)
    await choose(937,'phrase',2,4)
    const extended = [...all,[937,5,'phrase',initial[0][3]]]
    assert.deepEqual(await painted(),extended)
    await site.reload()
    await site.waitForFunction(() => CSS.highlights.size === 4)
    assert.deepEqual(await painted(),extended)
    // Removing the final occurrence must never move it onto another copy.
    await site.evaluate(() => document.querySelectorAll('p')[937].remove())
    await page.waitForFunction(() => document.querySelectorAll('.missing').length === 1)
    assert.deepEqual(await painted(),all)
    assert.equal(await page.locator('article').count(),4)
    console.log('PASS existing marks and exact late occurrence on a long article')
    return
  }
  // Losing an identical passage must not transfer either mark to its twin.
  await site.evaluate(() => document.querySelectorAll('p')[3].remove())
  await page.waitForFunction(() => document.querySelectorAll('.missing').length === 2)
  assert.deepEqual(await painted(),[initial[0]])
  assert.equal(await page.locator('article').count(),3)
  // A reader may explicitly rebind one detached passage to the surviving text.
  const card = page.locator('article').filter({has:page.locator('.missing')}).first()
  const label = process.env.LAB_LOCALE === 'ja-JP' ? '再接続' : 'Reconnect'
  assert.ok((await card.locator('.missing').textContent()).toLowerCase().includes(label.toLowerCase()))
  await site.evaluate(() => {
    const node = document.querySelectorAll('p')[2].firstChild
    getSelection().setBaseAndExtent(node,2,node,4)
  })
  page.once('dialog',dialog => dialog.accept())
  await card.getByRole('button',{name:label,exact:true}).click()
  await page.waitForFunction(() => document.querySelectorAll('.missing').length === 1)
  assert.deepEqual((await painted()).map(row => row[0]),[0,2])
  assert.equal(await page.locator('article').count(),3)
  console.log('PASS multilingual repeats, independent identical passages, reload and safe detachment')
},true)
