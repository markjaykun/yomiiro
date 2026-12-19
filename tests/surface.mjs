import { build } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const [bundle] = await build({ configFile: false, logLevel: 'error',
  build: { write: false, lib: { entry: 'src/reading/surface.ts', formats: ['iife'], name: 'surface' } } })
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, channel: 'chromium' })
try {
  const page = await browser.newPage({ locale: process.env.LAB_LOCALE ?? 'en-US' })
  await page.setContent(`<p>前<span>猫</span> <b>📚</b>後</p>
    <p hidden>canary</p><p style="opacity:0">canary</p><div contenteditable>canary</div>
    <form>canary<input type=password value=canary></form><p>A<span hidden>canary</span>B</p>`)
  await page.addScriptTag({ content: bundle.output[0].code })
  const result = await page.evaluate(() => {
    const blocks = surface.scan()
    const selection = getSelection()
    const range = surface.rangeAt(blocks,1,5)
    selection.addRange(range)
    const span = surface.selected(blocks)
    const p = document.querySelector('p:last-child')
    selection.setBaseAndExtent(p.firstChild,0,p.lastChild,1)
    return [blocks.map(b => b.text), span, surface.selected(blocks)]
  })
  assert.deepEqual(result,[['前猫 📚後','A','B'],{ start:1,end:5,quote:'猫 📚',wholeRun:true,prefix:'前',suffix:'後' },null])
  await page.setContent('<main><nav>private</nav><p>thread</p><aside>private</aside><button>private</button></main>')
  assert.deepEqual(await page.evaluate(() => surface.scan(undefined,document.querySelector("main"),true).map(b => b.text)),["thread"])
  await page.setContent('<pre><code><span>if x:</span>\n  return 1</code></pre><table><tr><th>Name</th><th>Count</th></tr><tr><th>猫</th><td>42</td></tr></table>')
  const blocks = await page.evaluate(() => surface.snapshot(surface.scan()))
  assert.deepEqual(blocks[0],{kind:'code',text:'if x:\n  return 1'})
  assert.deepEqual(blocks.at(-1),{kind:'cell',text:'42',columnLabel:2,rowLabel:3})
  console.log('PASS visible cross-inline selection and private content barriers')

  // A document's text budget is independent of the number of paragraphs.
  await page.setContent('<p>one</p>'.repeat(256) + '<p>last</p>')
  assert.deepEqual(await page.evaluate(() => {
    const runs = surface.scan()
    return [runs.length, runs.at(-1).offset, surface.rangeAt(runs,768,772).toString()]
  }),[257,768,'last'])
  await assert.rejects(page.evaluate(() => surface.snapshot(surface.scan())),/Snapshot too large/)
  await page.setContent(('<p>' + 'a'.repeat(4096) + '</p>').repeat(256))
  assert.equal(await page.evaluate(() => surface.scan().length),256)
  await assert.rejects(page.evaluate(() => {
    document.body.appendChild(document.createElement('p')).textContent = 'x'
    surface.scan()
  }),/Scope too large/)
  console.log('PASS long articles, bounded text offsets and independent snapshot limit')
} finally { await browser.close() }
