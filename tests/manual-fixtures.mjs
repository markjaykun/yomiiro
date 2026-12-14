// Generate local, disposable inputs only. Never use a personal profile.
import { chromium } from 'playwright-core'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { startSink } from './egress.mjs'

if (!process.env.CHROME_PATH) throw Error('Set CHROME_PATH to Chrome for Testing')
await mkdir('.local',{recursive:true})
const folder = await mkdtemp('.local/manual-')
const save = (name,data) => writeFile(join(folder,name),data,{flag:'wx'})
const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<title>Yomiiro synthetic reading sample</title>
<main><h1>Local sample</h1><p>Find the <strong>red term</strong> again.</p>
<p lang="ja">読み色の例文です。</p>
<pre>if ready:
    review()</pre>
<table><tr><th>Topic</th><th>Score</th></tr><tr><th>Search</th><td>42</td></tr></table>
<p hidden>NEVER-EXPORT-HIDDEN</p><p>Unrelated paragraph: OMIT-THIS</p></main></html>`
await save('sample.html',html)
await save('same-text.html',html)
await save('changed.html',html.replace('Find','Locate'))
const sink = await startSink()
let browser
try {
  browser = await chromium.launch({executablePath:process.env.CHROME_PATH,proxy:{server:sink.url}})
  const context = await browser.newContext()
  await sink.verify(context)
  await context.setOffline(true)
  const page = await context.newPage()
  await page.setContent(`<p>BlueExample</p><p lang="ja">読み色の例文です。</p>
    <p><a href="https://example.invalid/never">Inactive reference</a></p>
    <p style="break-before:page">BlueExample</p>
    <div style="break-before:page;background:black;width:80px;height:80px"></div>`)
  const pdf = await page.pdf({printBackground:true})
  await save('examples.pdf',pdf)
  await save('renamed.pdf',pdf)
  await save('changed.pdf',Buffer.concat([pdf,Buffer.from('\\n% changed bytes')]))
  sink.check()
  console.log('Synthetic kit',folder)
} finally {
  await browser?.close()
  sink.close()
}
