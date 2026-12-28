// Usage: node tests/upgrade.mjs /path/to/trusted/previous/build/safety
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { exerciseUpgrade } from './safety-context.mjs'
import { fixture, password } from './portable.mjs'
import { saveAnswer, next } from './learning-actions.mjs'
import { localized } from './ui-matrix.mjs'

const previous = process.argv[2]
assert.ok(previous,'Pass a trusted prior Yomiiro build directory')
const records = page => page.evaluate(async () => {
  const db = await new Promise((resolve,reject) => {
    const req = indexedDB.open('yomiiro')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  try {
    return await new Promise((resolve,reject) => {
      const req = db.transaction('rows').objectStore('rows').getAll()
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  } finally { db.close() }
})
let original, before
await exerciseUpgrade(previous,async ({context,page,root}) => {
  original = root
  await context.setOffline(true)
  await page.goto(root+'recovery.html')
  await page.setInputFiles('#file',{name:'synthetic.yomiiro',mimeType:'application/octet-stream',
    buffer:fixture(randomBytes(28).toString('hex'))})
  await page.fill('#unlock',password)
  await page.click('#inspect')
  await page.click('#apply')
  await page.waitForFunction(() => document.querySelector('#records').options.length === 10)
  await page.goto(root+'library.html')
  await page.click('#nav-marks')
  await page.waitForSelector('article.mark')
  if (await page.locator('.learning-button').count()) await saveAnswer(page)
  before = await records(page)
  assert.ok(before.some(r => r.type === 'highlight' && r.status === 'reviewing'))
  assert.ok(before.some(r => r.type === 'note' && r.text === 'Private canary'))
},async ({context,page,root}) => {
  assert.equal(root,original)
  await context.setOffline(true)
  await page.goto(root+'library.html')
  await page.waitForSelector('#learn-start')
  assert.deepEqual(await records(page),before)
  if (!before.some(r => r.type === 'learning')) {
    await page.click('#nav-marks')
    await saveAnswer(page)
    await page.click('#nav-recent')
  }
  await page.click('#open-questions')
  await page.click('.resume-question')
  assert.equal(await page.inputValue('dialog textarea'),next)
  await page.getByRole('button',{name:localized('Preview exact text','書き出す文章を確認')}).click()
  const prompt = await page.textContent('dialog pre')
  assert.ok(prompt.includes(next) && prompt.includes('例 📚'))
  assert.doesNotMatch(prompt,/canary|nearby vectors|fixture.invalid/i)
  assert.deepEqual((await records(page)).filter(r => r.type !== 'learning'),before.filter(r => r.type !== 'learning'))
})
console.log('PASS in-place offline upgrade preserves the original library and explicit disclosure')
