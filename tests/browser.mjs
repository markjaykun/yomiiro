import { checkReaderTimeout } from './pdf-timeout.mjs'
import { benchmarkSearch } from './library-benchmark.mjs'
import { checkRouteRaces } from './route-race.mjs'
import { startSink } from './egress.mjs'
import { measureLab } from './memory.mjs'
import { chromium } from 'playwright-core'
import { createHash } from 'node:crypto'
import {
  cp,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  writeFile,
} from 'node:fs/promises'
import assert from 'node:assert/strict'

import { tmpdir } from 'node:os'
import { join } from 'node:path'

const locale = process.env.LAB_LOCALE ?? 'en-US'
const digest = createHash('sha256')
for (const name of (await readdir('dist')).sort()) {
  digest.update(name).update('\0').update(await readFile(join('dist', name)))
}
console.log('Lab build', digest.digest('hex'), process.platform, process.arch, locale)

const manual = process.env.MANUAL_GRANT === '1'
const origins = ['https://fixture.invalid/*']
async function exercise(path, preGranted) {
  const id = createHash('sha256')
    .update(path, process.platform === 'win32' ? 'utf16le' : 'utf8')
    .digest('hex')
    .slice(0, 32)
    .replace(/./g, (c) => String.fromCharCode(97 + parseInt(c, 16)))
  const sink = await startSink()
  let context
  try {
    context = await chromium.launchPersistentContext('', {
      proxy: { server: sink.url },
      executablePath: process.env.CHROME_PATH,
      channel: 'chromium',
      headless: !manual,
      locale,
      args: ['--disable-extensions-except=' + path, '--load-extension=' + path],
    })
    const version = context.browser().version()
    console.log(version)
    if (process.env.EXPECT_CHROME) assert.equal(version, process.env.EXPECT_CHROME)
    await sink.verify(context)
    const requests = []
    await context.routeWebSocket('**/*', (socket) => {
      requests.push('WebSocket')
      return socket.close()
    })
    await context.route('**/*', (route) => {
      const url = route.request().url()
      if (url === 'https://embedded.invalid/' && route.request().isNavigationRequest()) {
        return route.fulfill({ contentType: 'text/html', body: '<p>private frame</p>' })
      }
      if (
        route.request().isNavigationRequest() &&
        ['https://fixture.invalid/a', 'https://fixture.invalid/b'].includes(url)
      ) {
        return route.fulfill({
          contentType: 'text/html',
          body: '<p>fixture</p><iframe src="https://embedded.invalid/"></iframe>',
        })
      }
      if (/^https?:/.test(url)) {
        requests.push(new URL(url).origin)
        return route.abort()
      }
      return route.continue()
    })
    const lab = await context.newPage()
    lab.on('console', (msg) => console.log(msg.text().slice(0, 200)))
    lab.on('pageerror', (err) => console.log(err.message))
    // Observe the extension page independently of request routing. Retain
    // only schemes so a failure cannot log a URL or its query parameters.
    const session = await context.newCDPSession(lab)
    await session.send('Network.enable')
    session.on('Network.requestWillBeSent', ({ request }) => {
      const scheme = new URL(request.url).protocol
      if (!['chrome-extension:', 'blob:', 'data:'].includes(scheme)) {
        requests.push(scheme)
      }
    })
    for (const offline of [false, true]) {
      await context.setOffline(offline)
      await lab.goto('chrome-extension://' + id + '/lab.html')
      assert.equal(await lab.evaluate(() => navigator.language), locale)
      await lab.locator('button').click({ timeout: 5000 })
      await lab.waitForFunction(() => !document.querySelector('button').disabled)
      const results = await lab.locator('pre').innerText()
      console.log(offline ? 'Offline' : 'Online', results)
      assert.doesNotMatch(results, /FAIL/)
      assert.equal(results.match(/^PASS/gm)?.length, 3)
      assert.deepEqual(requests, [])
    }
    if (!preGranted && process.env.PROFILE_LAB === '1') {
      await benchmarkSearch(lab)
      await measureLab(lab, session)
      assert.deepEqual(requests, [])
    }
    // Print an in-memory page so no system font files enter the repository.
    const sample = await context.newPage()
    await sample.setContent('<html lang="ja"><body style="font-size:32px">読み色</body></html>')
    const pdf = await sample.pdf({ width: '4in', height: '2in' })
    await sample.close()
    assert.ok(pdf.length <= 64 * 1024)
    const readPdf = (input) => lab.evaluate((bytes) => new Promise((resolve, reject) => {
      const { port1, port2 } = new MessageChannel()
      const timer = setTimeout(() => {
        port1.close()
        reject(new Error('PDF sandbox timed out'))
      }, 8000)
      port1.onmessage = ({ data }) => {
        clearTimeout(timer)
        port1.close()
        resolve(data)
      }
      const frame = document.querySelector('iframe')
      frame.contentWindow.postMessage(new Uint8Array(bytes), '*', [port2])
    }), Array.from(input))
    for (const bad of [new Uint8Array(), new Uint8Array(65537), pdf.subarray(0, 12)]) {
      assert.equal(await readPdf(bad), false)
    }
    console.log('PASS empty, oversized and truncated PDF rejection')
    const rendered = await readPdf(pdf)
    assert.ok(['exact', 'radical-U+2F8A'].includes(rendered))
    console.log('PASS offline Japanese PDF ink check. Text variant', rendered)
    if (!preGranted) await checkReaderTimeout(lab)
    await context.setOffline(false)
    sink.beginFixtureNavigation()
    const site = await context.newPage()
    await site.goto('https://fixture.invalid/a')
    const inject = () =>
      lab.evaluate(async () => {
        const [tab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        })
        try {
          const [result] = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: () => location.pathname,
          })
          return [result.documentId, result.result]
        } catch (error) {
          if (/cannot access/i.test(error.message)) return null
          throw error
        }
      })
    assert.deepEqual(requests, [])
    if (!preGranted) {
      assert.equal(await inject(), null)
      console.log('PASS denied injection')
      if (!manual) return sink.check()
    }
    if (manual) {
      await lab.bringToFront()
      console.log('Approve fixture.invalid in the disposable test window.')
      const granted = await lab.evaluate(
        (origins) =>
          Promise.race([
            chrome.permissions.request({ origins }),
            new Promise((resolve) =>
              setTimeout(() => resolve('timeout'), 60000),
            ),
          ]),
        origins,
      )
      assert.equal(granted, true)
    }
    await site.bringToFront()
    await checkRouteRaces(lab, site)
    const [doc, route] = await inject()
    assert.equal(route, '/a')
    const embedded = site.frame({ url: 'https://embedded.invalid/' })
    assert.equal(await embedded.locator('p').innerText(), 'private frame')
    const injectedFrames = await lab.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        func: () => location.origin,
      })
      return results.map(({ frameId, result }) => [frameId, result])
    })
    assert.deepEqual(injectedFrames, [[0, 'https://fixture.invalid']])
    console.log('PASS unapproved cross-origin frame excluded')
    await site.evaluate(() => history.pushState({}, '', '/b'))
    assert.deepEqual(await inject(), [doc, '/b'])
    await site.reload()
    assert.notEqual((await inject())[0], doc)
    console.log('PASS granted fixture, SPA route and reload')
    if (manual) {
      assert.equal(
        await lab.evaluate(
          (origins) => chrome.permissions.remove({ origins }),
          origins,
        ),
        true,
      )
      assert.equal(await inject(), null)
      console.log('PASS revocation')
    }
    assert.deepEqual(requests, [])
    sink.check()
  } finally {
    try {
      await context?.close()
    } finally {
      sink.close()
    }
  }
}

await exercise(await realpath('dist'), false)
if (!manual) {
  // Headless Chrome cannot click the native grant dialog. Only this throwaway
  // copy has a required host. Never modify the built extension.
  const copy = await mkdtemp(join(tmpdir(), 'yomiiro-'))
  try {
    await cp('dist', copy, { recursive: true })
    const file = join(copy, 'manifest.json')
    const manifest = JSON.parse(await readFile(file, 'utf8'))
    assert.deepEqual(manifest.optional_host_permissions, origins)
    manifest.host_permissions = origins
    delete manifest.optional_host_permissions
    await writeFile(file, JSON.stringify(manifest))
    await exercise(await realpath(copy), true)
  } finally {
    await rm(copy, { recursive: true, force: true })
  }
}
