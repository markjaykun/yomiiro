import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { exercise, exerciseRestarts } from './safety-context.mjs'
import { fixture, sample, password } from './portable.mjs'
import { answer, next, saveAnswer, openSaved } from './learning-actions.mjs'
import { localized } from './ui-matrix.mjs'

const quote = 'Embeddings are vectors.'
const rows = sample()
rows[3].quote = quote
rows[3].end = quote.length
rows[6].blocks[0].text = quote
const initial = fixture('03'.repeat(28),rows)
let backup

async function restore({page,root,context},buffer,count) {
  await context.setOffline(true)
  await page.goto(root+'recovery.html')
  await page.setInputFiles('#file',{name:'synthetic.yomiiro',mimeType:'application/octet-stream',buffer})
  await page.fill('#unlock',password)
  await page.click('#inspect')
  await page.click('#apply')
  await page.waitForFunction(n => document.querySelector('#records').options.length === n,count)
}

async function resume({page,root,context}) {
  await context.setOffline(true)
  await page.goto(root+'library.html')
  await page.click('#nav-marks')
  await openSaved(page).click()
  await page.getByRole('button',{name:localized('Ask a follow-up','追加で質問する')}).click()
  await page.evaluate(() => Object.defineProperty(navigator.clipboard,'writeText',{
    value:async text => { window.copied = text },
  }))
  await page.getByRole('button',{name:localized('Preview exact text','書き出す文章を確認')}).click()
  const preview = await page.textContent('dialog pre')
  assert.ok(preview.includes(quote) && preview.includes(next))
  assert.doesNotMatch(preview,/nearby vectors|canary|fixture.invalid/i)
  await page.click('dialog .ask-copy')
  await page.waitForFunction(() => !!window.copied)
  assert.equal(await page.evaluate(() => window.copied),preview)
}

await exerciseRestarts(async session => {
  await restore(session,initial,10)
  const {page,root} = session
  await page.goto(root+'library.html')
  await page.click('#nav-marks')
  await saveAnswer(page)
  await page.goto(root+'recovery.html')
  await page.fill('#password',password)
  await page.fill('#repeat',password)
  const [download] = await Promise.all([page.waitForEvent('download'),page.click('#backup')])
  backup = await readFile(await download.path())
  assert.ok(!backup.includes(answer) && !backup.includes(next))
},resume)

await exercise(async session => {
  await restore(session,backup,11)
  await resume(session)
},false,true)
console.log('PASS offline follow-up after Chrome restart and encrypted restore to a fresh profile')
