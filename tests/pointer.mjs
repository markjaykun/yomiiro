import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'
import { localized } from './ui-matrix.mjs'

await exercise(async ({ page, context, root, sink }) => {
  await page.goto(root + 'panel.html')
  const site = await context.newPage()
  await site.setViewportSize({ width:320, height:480 })
  sink.beginFixtureNavigation()
  let quirks = false
  await site.route('https://fixture.invalid/', r => r.fulfill({ contentType:'text/html',
    body:quirks ? '<style>html{overflow:scroll;min-width:800px;min-height:900px}' +
      '::-webkit-scrollbar{width:15px;height:15px}</style><p style="margin:215px 0 0 250px"><b>Edge</b></p>' :
      '<!doctype html><html lang="fr"><style>html{overflow:scroll}::-webkit-scrollbar{width:15px;height:15px}</style>' +
      '<main style="margin:215px 24px;font:18px Georgia"><p>Try <b>tenant isolation</b> here.</p><p><b>Another example</b> for review.</p></main>' }))
  await site.goto('https://fixture.invalid/')
  await page.waitForSelector('.swatch')
  const current = () => page.evaluate(async () => chrome.runtime.sendMessage({
    op:'panel', windowId:(await chrome.windows.getCurrent()).id,
  }))
  const persisted = async () => (await current()).rows.filter(r => r.type === 'highlight')
  const cdp = await context.newCDPSession(site)
  const clickWidget = async pattern => {
    const {root} = await cdp.send('DOM.getDocument',{depth:-1,pierce:true})
    const find = (node, match) => match(node) ? node :
      [...node.children ?? [],...node.shadowRoots ?? []].map(n => find(n,match)).find(Boolean)
    const target = find(root,n => n.localName === 'button' && n.children?.some(c => pattern.test(c.nodeValue)))
    assert.ok(target)
    const {model:{content:q}} = await cdp.send('DOM.getBoxModel',{nodeId:target.nodeId})
    await site.mouse.click((q[0]+q[4])/2,(q[1]+q[5])/2)
  }
  const drag = async index => {
    const b = await site.locator('b').nth(index).boundingBox()
    await site.mouse.move(b.x+1,b.y+8)
    await site.mouse.down()
    await site.mouse.move(b.x+b.width-1,b.y+8,{ steps:10 })
    await site.mouse.up()
    return b
  }
  const first = await drag(0)
  const host = site.locator('html > div')
  assert.equal(await site.locator('html').getAttribute('lang'),'fr')
  assert.equal(await host.getAttribute('lang'),localized('en','ja'))
  const bar = await host.boundingBox()
  const viewport = await site.evaluate(() => ({width:document.documentElement.clientWidth,height:document.documentElement.clientHeight}))
  assert.ok(viewport.width < 320 && viewport.height < 480,'Expected classic scrollbars on both axes')
  assert.ok(bar && bar.width === Math.min(420,viewport.width-16) &&
    bar.x >= 8 && bar.y >= 8 && bar.x+bar.width <= viewport.width-8 && bar.y+bar.height <= viewport.height-8,
  JSON.stringify({bar,first,viewport}))
  await clickWidget(/Keep color|同じ色で続ける/)
  assert.equal((await persisted()).length,0)
  await clickWidget(/Interesting idea|興味深い考え/)
  await site.waitForFunction(() => CSS.highlights.size === 1)
  assert.equal((await persisted()).length,1)
  assert.ok((await host.boundingBox()).y < first.y)
  await site.keyboard.press('Shift+ArrowLeft')
  assert.equal(await site.evaluate(() => CSS.highlights.size),1)
  await site.locator('b').first().dblclick({position:{x:18,y:9}})
  assert.equal(await site.evaluate(() => getSelection().toString()),'tenant')
  assert.equal(await host.count(),1)
  const firstMark = (await current()).rows.find(r => r.type === 'highlight')
  await drag(1)
  await site.waitForFunction(() => [...CSS.highlights.values()].some(highlight =>
    [...highlight].some(range => range.toString().includes('Another example'))))
  const rows = (await current()).rows
  assert.equal(rows.filter(r => r.type === 'highlight').length,2)
  assert.equal(rows.find(r => r.type === 'segment' && r.highlight === firstMark.id).quote,'tenant isolation')
  await site.keyboard.press('Escape')
  assert.equal(await host.count(),0)
  await site.locator('b').first().dblclick({position:{x:18,y:9}})
  assert.equal(await site.evaluate(() => getSelection().toString()),'tenant')
  assert.equal(await host.count(),1)
  assert.equal(await site.evaluate(() => CSS.highlights.size),2)
  await site.keyboard.press('Escape')
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:first.x+8,y:first.y+8}]})
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  // Simulate a native selection handle update after touchend.
  await site.evaluate(() => {
    const text = document.querySelector('b').firstChild
    getSelection().setBaseAndExtent(text,7,text,text.length)
  })
  await host.waitFor()
  assert.equal((await persisted()).length,2)
  await site.keyboard.press('Escape')
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false})
  console.log('PASS delayed touch selection offers the toolbar without saving')
  quirks = true
  await site.reload()
  const viewportQuirks = await site.evaluate(() => ({
    mode:document.compatMode, rootWidth:document.documentElement.clientWidth,
    width:visualViewport.width,height:visualViewport.height,
  }))
  assert.equal(viewportQuirks.mode,'BackCompat')
  assert.ok(viewportQuirks.rootWidth > 320 && viewportQuirks.width < 320 && viewportQuirks.height < 480)
  await page.waitForSelector('.missing')
  await drag(0)
  const barQuirks = await host.boundingBox()
  assert.ok(barQuirks && barQuirks.width === Math.min(420,viewportQuirks.width-16) &&
    barQuirks.x >= 8 && barQuirks.y >= 8 && barQuirks.x+barQuirks.width <= viewportQuirks.width-8 &&
    barQuirks.y+barQuirks.height <= viewportQuirks.height-8, JSON.stringify({barQuirks,viewportQuirks}))
  assert.equal((await persisted()).length,2)
  await clickWidget(/Interesting idea|興味深い考え/)
  await site.waitForFunction(() => CSS.highlights.size === 1)
  assert.equal((await persisted()).length,3)
  console.log('PASS ordinary pointer save: one click; Keep color: two setup clicks, zero additional repeat clicks')
  console.log('PASS visible pointer toolbar, continuous color and Escape')
},true,false,true)
