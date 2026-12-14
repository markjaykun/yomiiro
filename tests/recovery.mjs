import { exercise } from './safety-context.mjs'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { fixture, sample, key, password, verifyDownload } from './portable.mjs'

const source = fixture(process.env.PEER_VECTOR ?? 'b8d4c9207dca1a369ec6c83c92778061805fd54f9a77ee36fcf1cee9:' +
  '66630291045196bd2be7c7a43b53277b73814dc1165482bdd238fb7e69bf7d33')
await exercise(async ({ page, context, root }) => {
  await page.goto(root + 'access.html')
  const [view] = await Promise.all([context.waitForEvent('page'), page.click('#footer button:last-child')])
  await view.waitForURL(root + 'recovery.html')
  await context.setOffline(true)
  const ready = async count => {
    await view.waitForSelector('#tools:not([disabled])')
    assert.equal(await view.locator('#records option').count(), count)
    assert.equal(await view.inputValue('#unlock'), '')
  }
  const inspect = async (buffer, secret = password) => {
    await view.setInputFiles('#file', { name: 'fixture.yomiiro', mimeType: 'application/octet-stream', buffer })
    await view.fill('#unlock', secret)
    await view.click('#inspect')
  }
  const restore = async (bytes, resolution) => {
    await inspect(bytes)
    await view.waitForSelector('#preview')
    assert.equal(await view.isDisabled('#apply'), !!resolution)
    if (resolution) await view.selectOption('#choice', resolution)
    await view.click('#apply')
    await ready(10)
  }
  await ready(0)
  assert.equal(await view.getAttribute('html', 'lang'), process.env.LAB_LOCALE === 'ja-JP' ? 'ja' : 'en')
  await inspect(source)
  await view.waitForSelector('#preview')
  await view.click('#cancel')
  await ready(0)
  await restore(source)
  await view.reload()
  await ready(10)
  await restore(source)
  await inspect(source, 'wrong')
  await ready(10)
  const damaged = Buffer.from(source)
  damaged[damaged.length - 1] ^= 1
  await inspect(damaged)
  await ready(10)
  await inspect(fixture('03'.repeat(28), sample().slice(1)))
  await ready(10)
  const changed = sample()
  changed[0].title = '<img src=https://fixture.invalid/attack>'
  const edit = fixture('02'.repeat(28), changed)
  await restore(edit, 'keep')
  assert.ok((await view.textContent('#records')).includes('Synthetic'))
  await restore(edit, 'replace')
  assert.ok((await view.textContent('#records')).includes('<img'))
  await restore(source, 'replace')
  await view.fill('#password', password)
  await view.fill('#repeat', password)
  const [download] = await Promise.all([view.waitForEvent('download'), view.click('#backup')])
  const bytes = await readFile(await download.path())
  verifyDownload(bytes)
  await ready(10)
  assert.equal(await view.inputValue('#password'), '')
  view.on('dialog', d => d.accept())
  const other = await context.newPage()
  await other.goto(root + 'recovery.html')
  await other.waitForSelector('#tools:not([disabled])')
  await other.setInputFiles('#file', { name: 'other.yomiiro', mimeType: 'application/octet-stream', buffer: bytes })
  await other.fill('#unlock', password)
  await other.click('#inspect')
  await other.waitForSelector('#preview')
  for (const [id, count] of [[3, 8], [7, 7], [1, 4]]) {
    await view.selectOption('#records', key(id))
    await view.click('#remove')
    await ready(count)
    await other.waitForFunction(n => document.querySelector('#preview').hidden &&
      document.querySelector('#records').options.length === n, count)
    await view.reload()
    await ready(count)
  }
  await other.close()
  assert.equal(await view.evaluate(() => chrome.runtime.sendMessage({ op: 'pause', value: true })), true)
  await view.click('#clear')
  await ready(0)
  await view.reload()
  await ready(0)
  assert.deepEqual(await view.evaluate(() => chrome.runtime.sendMessage({ op: 'status' })),
    { paused: false, excluded: [], origins: [] })
  await restore(bytes)
})
console.log('PASS offline recovery, conflict handling, cancellation, deletion and encrypted round trip')
