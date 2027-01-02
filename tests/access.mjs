import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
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
      const invalid = await context.newPage()
      await invalid.goto(root+'library.html#import-extra')
      assert.equal(await invalid.evaluate(() => chrome.runtime.sendMessage({op:'state'})),undefined)
      assert.equal(await invalid.locator('dialog[open]').count(),0)
      await invalid.close()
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
    const reopen = page.getByRole('button',{name:localized('Reopen in Yomiiro','読み色で開き直す'),exact:true})
    const body = await page.pdf()
    for (const path of ['/pdf/1234.56789v1','/download?id=42','/pdf/html']) {
      const url = 'https://fixture.invalid'+path
      const html = path.endsWith('/html')
      let requests = 0
      await site.route(url,route => {
        requests++
        return route.fulfill(html ? {contentType:'text/html',body:'<p>PDF guide</p>'}
          : {contentType:'application/pdf',body})
      })
      await site.goto(url)
      await page.reload()
      await page.locator('#options button').first().waitFor()
      assert.equal(await reopen.count(),html ? 0 : 1)
      assert.equal(requests,1)
    }
    console.log('PASS extensionless PDFs detected by type while HTML keeps site controls')
    await site.route('https://fixture.invalid/synthetic.PDF?one=1',route => route.fulfill({
      contentType:'text/html',body:'<p>Synthetic PDF-tab URL fixture</p>',
    }))
    await site.goto('https://fixture.invalid/synthetic.PDF?one=1')
    await page.reload()
    await reopen.waitFor()
    assert.match(await page.locator('#message').textContent(),/downloaded copy|ダウンロードした PDF/)
    const [reader] = await Promise.all([context.waitForEvent('page'),reopen.click()])
    await reader.waitForURL(root+'pdf.html#downloaded-copy')
    await reader.getByText(localized(
      'Choose or drop the downloaded copy. Yomiiro won’t download it.',
      'ダウンロードした PDF を選択するか、ここにドロップしてください。読み色はダウンロードしません。',
    ),{exact:true}).waitFor()
    console.log('PASS web PDF tab offers the downloaded-copy reader without a second request')
    console.log('PASS sender separation, forged payloads, replay, navigation, pause and exclusion')
  }, granted)
}

await exercise(async ({page,context,root}) => {
  const dir = await mkdtemp(join(tmpdir(),'yomiiro-local-pdf-'))
  const fixture = join(dir,'local-canary.pdf')
  try {
    const id = new URL(root).host
    const settings = await context.newPage()
    await settings.goto('chrome://extensions/?id='+id)
    await settings.evaluate(id => chrome.developerPrivate.updateExtensionConfiguration({extensionId:id,fileAccess:true}),id)
    await settings.close()
    await page.goto(root+'access.html')
    assert.equal(await page.evaluate(() => chrome.extension.isAllowedFileSchemeAccess()),true)

    const source = await context.newPage()
    await source.setContent('<p>Local synthetic example</p>')
    await source.pdf({path:fixture})
    const local = pathToFileURL(fixture).href
    await source.goto(local)
    await source.bringToFront()
    await page.waitForFunction(async url => {
      const [tab] = await chrome.tabs.query({active:true,currentWindow:true})
      return tab?.url === url && !tab.pendingUrl && tab.status === 'complete'
    },local)
    await page.reload()
    const reopen = page.getByRole('button',{name:localized('Reopen in Yomiiro','読み色で開き直す'),exact:true})
    await reopen.waitFor()
    assert.match(await page.locator('#message').textContent(),/this local PDF|このローカル PDF/)
    const [reader] = await Promise.all([context.waitForEvent('page'),reopen.click()])
    await reader.locator('#text').getByText('Local synthetic example').waitFor()
    await reader.waitForURL(root+'pdf.html')
    assert.doesNotMatch(await reader.content(),/local-canary/)

    const forged = await context.newPage()
    await forged.goto(root+'pdf.html#local='+crypto.randomUUID())
    await forged.getByText(localized(
      'Couldn’t reopen the local PDF. Choose or drop the saved file.',
      'ローカル PDF を開き直せませんでした。保存済みのファイルを選択するかドロップしてください。',
    ),{exact:true}).waitFor()
    assert.equal(await forged.locator('#text').isVisible(),false)
    console.log('PASS granted file PDF reopens locally and forged handoff falls back to the picker')
  } finally {
    await rm(dir,{recursive:true,force:true})
  }
},['file:///*'])
