import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'

await exercise(async ({ page, context, root, sink }) => {
  await page.goto(root + 'access.html')
  const site = await context.newPage()
  sink.beginFixtureNavigation()
  await site.goto('https://fixture.invalid/')
  const control = msg => page.evaluate(m => chrome.runtime.sendMessage(m),msg)
  await control({ op:'pause', value:false })
  await context.setOffline(true)
  await site.evaluate(() => {
    document.body.innerHTML = '<p>Try <b>tenant isolation</b> here.</p><input value="DO-NOT-KEEP"><div hidden>HIDDEN-CANARY</div>'
  })
  const count = () => page.evaluate(async () => {
    const db = await new Promise(resolve => {
      const open = indexedDB.open('yomiiro')
      open.onsuccess = () => resolve(open.result)
    })
    return new Promise(resolve => {
      const read = db.transaction('rows').objectStore('rows').getAll()
      read.onsuccess = () => { db.close(); resolve(read.result) }
    })
  })
  await page.waitForFunction(async () => {
    const [tab] = await chrome.tabs.query({ active:true,currentWindow:true })
    const [frame] = await chrome.scripting.executeScript({ target:{ tabId:tab.id }, func: () => chrome.runtime.sendMessage({ op:"ready" }) })
    return frame.result === true
  })
  assert.deepEqual(await count(),[])
  const forged = await page.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active:true,currentWindow:true })
    const [frame] = await chrome.scripting.executeScript({
      target: {tabId:tab.id},func: async () => {
        const send = m => chrome.runtime.sendMessage(m)
        return [await send({ op:'panel',windowId:1 }), await send({ op:'swatch', version:'a'.repeat(64),ticket:crypto.randomUUID() })]
      },
    })
    return frame.result
  })
  assert.deepEqual(forged,[false,false])
  await site.evaluate(() => {
    const text = document.querySelector('b').firstChild
    getSelection().setBaseAndExtent(text,0,text,text.length)
    document.dispatchEvent(new KeyboardEvent('keydown',{ key:'2', bubbles:true }))
  })
  assert.deepEqual(await count(),[])
  await site.keyboard.press('Shift+ArrowLeft')
  await site.keyboard.press('2')
  await site.waitForFunction(() => CSS.highlights.size === 1)
  const rows = await count()
  const mark = rows.find(r => r.type === 'highlight')
  assert.equal(rows.find(r => r.id === mark.tag).shortcut,'2')
  assert.equal(rows.find(r => r.type === 'segment').quote,'tenant isolatio')
  assert.doesNotMatch(JSON.stringify(rows),/DO-NOT-KEEP|HIDDEN-CANARY|fixture.invalid/)
  await control({ op:'pause',value:true })
  await site.waitForFunction(() => CSS.highlights.size === 0)
  console.log('PASS trusted shortcut, inert page input, no browsing log, no hidden canaries, pause teardown')
},true,true)
