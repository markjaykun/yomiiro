import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startSink } from './egress.mjs'

// Chrome keeps only the last --disable-features switch. Preserve Playwright's
// network isolation flags instead of overriding them with one feature.
async function formFlags(proxy) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, channel:'chromium', args:['--enable-automation'], proxy })
  try {
    const session = await browser.newBrowserCDPSession()
    const flags = await session.send('Browser.getBrowserCommandLine')
    const existing = flags.arguments.find(arg => arg.startsWith('--disable-features='))
    assert.ok(existing)
    return [existing + ',AutofillServerCommunication']
  } finally { await browser.close() }
}

export async function exercise(test, granted = false, formFixture = false, classicScrollbars = false) {
  return launch(test,granted,formFixture,'',classicScrollbars)
}

export async function exerciseRestarts(...steps) {
  const profile = await mkdtemp(join(tmpdir(),'yomiiro-restart-'))
  try {
    for (const step of steps) await launch(step,false,true,profile)
  } finally { await rm(profile,{recursive:true,force:true,maxRetries:3}) }
}

// Keep Chrome's unpacked extension ID stable by reusing one path across restarts.
// Only replace the disposable copy while the browser is closed.
export async function exerciseUpgrade(previous,before,after) {
  const scratch = await mkdtemp(join(tmpdir(),'yomiiro-upgrade-'))
  const profile = join(scratch,'profile')
  const extension = join(scratch,'extension')
  try {
    await cp(previous,extension,{recursive:true})
    await launch(before,false,true,profile,false,extension)
    await rm(extension,{recursive:true})
    await cp('build/safety',extension,{recursive:true})
    await launch(after,false,true,profile,false,extension)
  } finally { await rm(scratch,{recursive:true,force:true,maxRetries:3}) }
}

async function launch(test,granted,formFixture,profile,classicScrollbars = false,extension = 'build/safety') {
  const sink = await startSink()
  let context, scratch, disposableProfile
  try {
    let path = await realpath(extension)
    if (granted) {
      scratch = await mkdtemp(join(tmpdir(), 'yomiiro-safety-'))
      await cp(path, scratch, { recursive: true })
      path = await realpath(scratch)
      // Alias a chat adapter only inside the temporary fixture extension.
      if (granted === 'chat') for (const name of ['broker.js','client.js']) {
        const script = join(path,name)
        const code = await readFile(script,'utf8')
        assert.ok(code.includes('chatgpt.com'))
        await writeFile(script,code.replaceAll('chatgpt.com','fixture.invalid'))
      }
      const file = join(path, 'manifest.json')
      const manifest = JSON.parse(await readFile(file, 'utf8'))
      manifest.host_permissions = Array.isArray(granted) ? granted : ['https://fixture.invalid/*']
      delete manifest.optional_host_permissions
      await writeFile(file, JSON.stringify(manifest))
    }
    const locale = process.env.LAB_LOCALE ?? 'en-US'
    if (!profile) {
      disposableProfile = await mkdtemp(join(tmpdir(), 'yomiiro-profile-'))
      profile = disposableProfile
    }
    // Playwright emulates page locale; Chrome's native popup uses profile preferences.
    const preferences = join(profile, 'Default', 'Preferences')
    await mkdir(join(profile, 'Default'), {recursive:true})
    try {
      await writeFile(preferences, JSON.stringify({
        intl:{ accept_languages:locale, selected_languages:locale },
        browser:{ enable_spellchecking:false },
        spellcheck:{ dictionary:'', dictionaries:[] },
      }), {flag:'wx'})
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
    context = await chromium.launchPersistentContext(profile, {
      channel: 'chromium', executablePath: process.env.CHROME_PATH,
      locale, headless: true,
      ignoreDefaultArgs: classicScrollbars ? ['--hide-scrollbars'] : undefined,
      args: ['--disable-extensions-except=' + path, '--load-extension=' + path,
        // Chrome's form classifier can contact Autofill even on a page emulating offline mode.
        ...(formFixture ? await formFlags({ server: sink.url }) : [])],
      proxy: { server: sink.url },
    })
    if (process.env.EXPECT_CHROME) assert.equal(context.browser().version(), process.env.EXPECT_CHROME)
    context.setDefaultTimeout(12000)
    await sink.verify(context)
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker')
    const root = new URL(worker.url()).href.replace(/broker\.js$/, '')
    const unexpected = []
    context.on('weberror', () => unexpected.push('page error'))
    await context.routeWebSocket('**/*', ws => {
      unexpected.push('socket')
      return ws.close()
    })
    await context.route('**/*', route => {
      const req = route.request()
      if (req.url() === 'https://fixture.invalid/' && req.isNavigationRequest()) {
        return route.fulfill({ contentType: 'text/html', body: '<p>Fixture</p>' })
      }
      if (/^https?:/.test(req.url())) {
        unexpected.push('network')
        return route.abort()
      }
      return route.continue()
    })
    const page = await context.newPage()
    await test({ page, context, root, worker, sink })
    assert.deepEqual(unexpected, [])
    sink.check()
  } finally {
    try { await context?.close() }
    finally {
      sink.close()
      if (scratch) await rm(scratch, { recursive: true, force: true })
      if (disposableProfile) await rm(disposableProfile, { recursive:true, force:true, maxRetries:3 })
    }
  }
}
