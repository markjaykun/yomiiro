import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'

for (const both of [false,true]) await exercise(async ({page,context,root,sink}) => {
  await page.goto(root+'panel.html')
  const controls = await context.newPage()
  await controls.goto(root+'access.html')
  const exclude = (host,value) => controls.evaluate(([host,value]) =>
    chrome.runtime.sendMessage({op:'exclude',host,value}),[host,value])
  const site = await context.newPage()
  sink.beginFixtureNavigation()
  await site.route('https://fixture.invalid/',r => r.fulfill({contentType:'text/html',
    body:'<p>Parent</p><iframe src="https://embedded.invalid/"></iframe>'}))
  await site.route('https://embedded.invalid/',r => r.fulfill({contentType:'text/html',body:'<p>Child</p>'}))
  await site.goto('https://fixture.invalid/')
  const open = page.getByRole('button',{name:/Read a permitted|許可済み/})
  const tools = page.locator('#page-tools')
  async function openTools() {
    await tools.waitFor()
    if (await tools.getAttribute('open') === null) await tools.locator(':scope > summary').click()
  }
  await openTools()
  await open.click()
  if (!both) {
    await page.getByText(/Allow both|両方のサイト/).waitFor()
    assert.equal(await page.locator('#page-host').innerText(),'fixture.invalid')
    return
  }
  await page.getByText('embedded.invalid',{exact:true}).waitFor()
  const frame = site.frames()[1]
  await frame.evaluate(() => {
    const text = document.querySelector('p').firstChild
    getSelection().setBaseAndExtent(text,0,text,5)
  })
  await page.locator('.swatch').first().click()
  await page.waitForSelector('article')
  await frame.waitForFunction(() => CSS.highlights.size === 1)
  for (const host of ['https://embedded.invalid/*','https://fixture.invalid/*']) {
    assert.equal(await exclude(host,true),true)
    await frame.waitForFunction(() => CSS.highlights.size === 0)
    await page.waitForSelector('article',{state:'detached'})
    if (host.includes('embedded')) {
      await openTools()
      await open.click()
      await page.getByText(/Allow both|両方のサイト/).waitFor()
    } else {
      await open.waitFor({state:'detached'})
    }
    assert.equal(await exclude(host,false),true)
    await page.getByText('fixture.invalid',{exact:true}).waitFor()
    assert.equal(await frame.evaluate(() => CSS.highlights.size),0)
    await openTools()
    await open.click()
    await frame.waitForFunction(() => CSS.highlights.size === 1)
    await page.waitForSelector('article')
  }
  await site.evaluate(() => history.pushState({},'','/other'))
  // Wait for the new parent view before expanding its replacement tools.
  await page.getByText('fixture.invalid',{exact:true}).waitFor()
  await openTools()
  await open.waitFor()
  await frame.waitForFunction(() => CSS.highlights.size === 0)
  await open.click()
  await page.getByText('embedded.invalid',{exact:true}).waitFor()
  assert.equal(await page.locator('article').count(),0)
  await site.evaluate(() => document.body.append(document.querySelector('iframe').cloneNode()))
  // Wait for the new parent view before expanding its replacement tools.
  await page.getByText('fixture.invalid',{exact:true}).waitFor()
  await openTools()
  await open.waitFor()
  await open.click()
  await page.getByText(/Allow both|両方のサイト/).waitFor()
  console.log('PASS dual grants, embedded capture, parent isolation and duplicate refusal')
},both ? ['https://fixture.invalid/*','https://embedded.invalid/*'] : true)
