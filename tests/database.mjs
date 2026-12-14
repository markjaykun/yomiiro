import { build } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const bundle = await build({
  configFile: false, logLevel: 'error',
  build: { write: false, lib: { entry: 'tests/database-probe.ts', formats: ['iife'], name: 'probe' } },
})
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, channel: 'chromium' })
try {
  if (process.env.EXPECT_CHROME) assert.equal(browser.version(), process.env.EXPECT_CHROME)
  const page = await browser.newPage({ locale: process.env.LAB_LOCALE ?? 'en-US' })
  await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<title>Pending</title>' }))
  await page.goto('https://fixture.invalid/')
  await page.addScriptTag({ content: bundle[0].output[0].code })
  await page.waitForFunction(() => document.title !== 'Pending', null, { timeout: 6000 })
  assert.equal(await page.title(), 'PASS')
  console.log('PASS IndexedDB upgrade, abort, simulated quota, stale and replayed writes')
} finally { await browser.close() }
