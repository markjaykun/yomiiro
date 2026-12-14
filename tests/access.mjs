import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'
import { extensionLayoutMatrix, localized, namedAction } from './ui-matrix.mjs'

for (const granted of [false, true]) {
  await exercise(async ({ page, context, root, sink, worker }) => {
    await page.goto(root + 'access.html')
    const control = msg => page.evaluate(m => chrome.runtime.sendMessage(m), msg)
    const host = 'https://fixture.invalid/*'
    const state = await control({ op: 'status' })
    assert.deepEqual(state, { paused: false, excluded: [], origins: granted ? [host] : [] })
    await page.locator('#options button').first().waitFor()
    assert.equal(await control({ op: 'replace', rows: [] }), undefined)
    if (!granted) {
      await namedAction(page,'#footer button:first-child','Open library','ライブラリを開く')
      await page.locator('#settings summary').press('Enter')
      await extensionLayoutMatrix(page)
      const [pdf] = await Promise.all([
        context.waitForEvent('page'),
        page.getByRole('button',{name:localized('Open a PDF','PDF を開く'),exact:true}).click(),
      ])
      await pdf.waitForURL(root + 'pdf.html')
      await pdf.close()
      console.log('PASS popup layout matrix and PDF opens with one trusted click')
    }
    sink.beginFixtureNavigation()
    const site = await context.newPage()
    await site.goto('https://fixture.invalid/')
    const send = msg => page.evaluate(async message => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
      const [frame] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: data => chrome.runtime.sendMessage(data),
        args: [message],
      })
      return frame.result
    }, msg)
    if (!granted) {
      await assert.rejects(send({ op: 'begin' }), /cannot access/i)
      // A tab displaying access.html has a different sender from the toolbar.
      await worker.evaluate(() => chrome.action.openPopup())
      await page.waitForFunction(() =>
        chrome.extension.getViews({ type: 'popup' })[0]?.document.querySelector('#footer button'))
      assert.equal(await page.evaluate(() => {
        const popup = chrome.extension.getViews({ type: 'popup' })[0]
        return popup.document.querySelectorAll('#options button').length > 0
      }), true)
      assert.equal(await page.evaluate(() => {
        const popup = chrome.extension.getViews({ type:'popup' })[0]
        return popup.document.querySelector('#options button').textContent
      }),localized('Open library','ライブラリを開く'))
      assert.equal(await page.evaluate(() => chrome.extension.getViews({type:'popup'})[0].document.documentElement.lang),
        localized('en','ja'))
      // Programmatic opening has no activeTab gesture, so the popup cannot infer the site.
      assert.equal(await page.evaluate(() =>
        chrome.extension.getViews({type:'popup'})[0].document.getElementById('site').hidden),true)
      console.log('PASS no initial site grant and working toolbar popup')
      return
    }
    await page.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['client.js'] })
    })
    for (const msg of [{ op: 'status' }, { op: 'reset' }, { op: 'begin', documentId: 'other' },
      { op: 'state' }, { op:'visit',id:crypto.randomUUID() }, { op: 'export' }, { op: 'pause', value: true }, { op: 'delete' }]) {
      assert.equal(await send(msg), false)
    }
    const begin = () => send({ op: 'begin' })
    const use = token => send({ op: 'verify', token })
    const token = await begin()
    assert.equal(typeof token, 'string')
    assert.equal(await use(token), true)
    assert.equal(await use(token), false)
    const pending = await begin()
    await site.evaluate(() => history.pushState({}, '', '/moved'))
    assert.equal(await use(pending), false)
    for (const change of [{ op: 'pause' }, { op: 'exclude', host }]) {
      const stale = await begin()
      assert.equal(typeof stale, 'string')
      assert.equal(await control({ ...change, value: true }), true)
      assert.equal(await begin(), false)
      assert.equal(await control({ ...change, value: false }), true)
      assert.equal(await use(stale), false)
      assert.equal(await use(await begin()), true)
    }
    console.log('PASS sender separation, forged payloads, replay, navigation, pause and exclusion')
  }, granted)
}
