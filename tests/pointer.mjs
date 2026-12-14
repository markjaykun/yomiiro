import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'

await exercise(async ({ page, context, root, sink }) => {
  await page.goto(root + 'panel.html')
  const site = await context.newPage()
  await site.setViewportSize({ width:600, height:360 })
  sink.beginFixtureNavigation()
  await site.route('https://fixture.invalid/', r => r.fulfill({ contentType:'text/html',
    body:'<main style="margin:110px 50px;font:22px Georgia"><p>Try <b>tenant isolation</b> here.</p><p><b>Another example</b> for review.</p></main>' }))
  await site.goto('https://fixture.invalid/')
  await page.waitForSelector('h1')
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
  const bar = await host.boundingBox()
  assert.ok(bar && bar.x >= 0 && bar.y >= 0 && bar.x+bar.width <= 600 && bar.y+bar.height <= first.y)
  // The six swatches use fixed 32px targets, 5px gaps and 6px padding.
  await site.mouse.click(bar.x + 6 + 6*37 + 12,bar.y + 22)
  await site.mouse.click(bar.x + 22,bar.y + 22)
  await site.waitForFunction(() => CSS.highlights.size === 1)
  assert.ok((await host.boundingBox()).y < first.y)
  await drag(1)
  await site.waitForFunction(() => CSS.highlights.size === 2)
  await site.keyboard.press('Escape')
  assert.equal(await host.count(),0)
  console.log('PASS visible pointer toolbar, continuous color and Escape')
},true)
