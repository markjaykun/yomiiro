import { exercise } from './safety-context.mjs'
import { extensionLayoutMatrix, localized, namedAction } from './ui-matrix.mjs'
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
    await view.waitForSelector('#preview:not([hidden])')
    assert.equal(await view.evaluate(() => document.activeElement?.id), 'previewHeading')
    assert.equal(await view.isDisabled('#apply'), !!resolution)
    if (resolution) {
      assert.equal(await view.locator('#apply-hint').isVisible(), true)
      assert.equal(await view.getAttribute('#apply', 'aria-describedby'), 'apply-hint')
      await view.selectOption('#choice', resolution)
      assert.equal(await view.locator('#apply-hint').isVisible(), false)
    }
    await view.click('#apply')
    await ready(10)
  }
  await ready(0)
  assert.equal(await view.getAttribute('html', 'lang'), process.env.LAB_LOCALE === 'ja-JP' ? 'ja' : 'en')
  assert.equal(await view.locator('#danger-zone').evaluate(node => node.open), false)
  await namedAction(view,'#backup','Create backup','バックアップを作成')
  await extensionLayoutMatrix(view)

  await view.setViewportSize({ width: 320, height: 640 })
  assert.equal(await view.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false)
  await view.setViewportSize({ width: 1280, height: 800 })

  await inspect(source)
  await view.waitForSelector('#preview:not([hidden])')
  assert.equal(await view.evaluate(() => document.activeElement?.id), 'previewHeading')
  await view.click('#cancel')
  await ready(0)
  assert.equal(await view.evaluate(() => document.activeElement?.id), 'inspect')

  await restore(source)
  await view.reload()
  await ready(10)
  await restore(source)
  await inspect(source, 'wrong')
  await ready(10)
  assert.equal(await view.locator('#status').textContent(),localized(
    'Operation failed. Check the password, file, size or current library and retry.',
    '失敗しました。パスワード、ファイル、サイズ、現在のデータを確認してください。'))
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

  await view.click('#danger-zone summary')
  assert.equal(await view.locator('#danger-zone').evaluate(node => node.open), true)

  // Verify Cancel is default focus in destructive confirmation and Escape cancels cleanly.
  await view.selectOption('#records', key(3))
  await view.click('#remove')
  await view.waitForSelector('#confirm-dialog[open]')
  assert.equal(await view.evaluate(() => document.activeElement?.id), 'confirm-cancel')
  await view.keyboard.press('Escape')
  await view.waitForSelector('#confirm-dialog', { state: 'hidden' })
  assert.equal(await view.evaluate(() => document.activeElement?.id), 'remove')
  await ready(10)

  const other = await context.newPage()
  await other.goto(root + 'recovery.html')
  await other.waitForSelector('#tools:not([disabled])')
  await other.setInputFiles('#file', { name: 'other.yomiiro', mimeType: 'application/octet-stream', buffer: bytes })
  await other.fill('#unlock', password)
  await other.click('#inspect')
  await other.waitForSelector('#preview:not([hidden])')
  for (const [id, count] of [[3, 8], [7, 7], [1, 4]]) {
    if (!(await view.locator('#danger-zone').evaluate(node => node.open))) await view.click('#danger-zone summary')
    await view.selectOption('#records', key(id))
    await view.click('#remove')
    await view.waitForSelector('#confirm-dialog[open]')
    await view.click('#confirm-accept')
    await ready(count)
    assert.match(await view.locator('#status').textContent(), /Deleted locally|削除しました/)
    assert.equal(await view.evaluate(() => document.activeElement?.id), 'deleteHeading')
    await other.waitForFunction(n => document.querySelector('#preview').hidden &&
      document.querySelector('#records').options.length === n, count)
    await view.reload()
    await ready(count)
  }
  // Verify a concurrent library change closes an open delete confirmation dialog.
  await other.click('#danger-zone summary')
  await other.click('#remove')
  await other.waitForSelector('#confirm-dialog[open]')
  assert.equal(await view.evaluate(() => chrome.runtime.sendMessage({ op: 'pause', value: true })), true)
  await view.click('#danger-zone summary')
  await view.click('#clear')
  await view.waitForSelector('#confirm-dialog[open]')
  assert.equal(await view.evaluate(() => document.activeElement?.id), 'confirm-cancel')
  await view.click('#confirm-accept')
  await ready(0)
  await other.waitForFunction(() => !document.querySelector('#confirm-dialog').open)
  await other.close()
  await view.reload()
  await ready(0)
  assert.deepEqual(await view.evaluate(() => chrome.runtime.sendMessage({ op: 'status' })),
    { paused: false, excluded: [], origins: [] })
  await restore(bytes)
  assert.match(await view.locator('#status').textContent(), /Restore complete|復元しました/)
  assert.equal(await view.evaluate(() => document.activeElement?.id), 'inspect')
})
console.log('PASS offline recovery, conflict handling, cancellation, danger zone confirmation, deletion and encrypted round trip')
