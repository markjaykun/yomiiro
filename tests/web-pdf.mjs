import assert from 'node:assert/strict'
import { exercise } from './safety-context.mjs'

await exercise(async ({page,context,root,sink}) => {
  sink.beginFixtureNavigation()
  const site = await context.newPage()
  await site.setContent('<p>Test passage</p>')
  const body = await site.pdf()
  const url = 'https://fixture.invalid/pdf/123'
  await context.addCookies([{name:'private',value:'secret',url}])
  const requests = []
  let mode = 'ok'
  await site.route(url,async route => {
    const request = route.request()
    if (!request.isNavigationRequest()) {
      requests.push(await request.allHeaders())
      if (mode === 'redirect') return route.fulfill({status:302,headers:{location:'/other'}})
      if (mode === 'html') return route.fulfill({contentType:'text/html',body})
    }
    return route.fulfill({contentType:'application/pdf',body})
  })
  await site.goto(url)
  await page.goto(root+'access.html')
  const reopen = page.locator('#options button').first()
  await reopen.waitFor()
  assert.equal(requests.length,0)
  for (mode of ['ok','html','redirect']) {
    await site.bringToFront()
    await page.reload()
    const [reader] = await Promise.all([context.waitForEvent('page'),reopen.click()])
    if (mode === 'ok') {
      await reader.locator('#text span').first().waitFor()
      assert.equal(await reader.innerText('#text'),'Test passage')
      await reader.locator('#drop-hint button').click()
      assert.equal(await site.evaluate(() => document.visibilityState),'visible')
    } else {
      await reader.locator('#feedback').filter({hasText:/Couldn’t retrieve|再取得できません/}).waitFor()
      assert.equal(await reader.locator('iframe').count(),0)
    }
    await reader.close()
  }
  await site.bringToFront()
  const enable = page.getByRole('button',{name:/Automatically open PDFs|の PDF を自動で開く/})
  const disable = page.getByRole('button',{name:/Stop opening PDFs|の PDF の自動表示を停止/})
  await page.reload()
  await page.locator('#settings summary').click()
  await enable.click()
  await disable.waitFor()
  mode = 'ok'
  const [auto] = await Promise.all([context.waitForEvent('page'),site.reload()])
  await auto.locator('#text span').first().waitFor()
  assert.equal(requests.length,4)
  await auto.close()
  await site.bringToFront()
  await disable.click()
  await enable.waitFor()
  await site.reload()
  await page.reload()
  await reopen.waitFor()
  assert.equal(requests.length,4)
  console.log('PASS separate opt-in for automatic PDF opening')
  const forged = await context.newPage()
  await forged.goto(root+'pdf.html#web='+crypto.randomUUID())
  await forged.locator('#feedback').filter({hasText:/Couldn’t retrieve|再取得できません/}).waitFor()
  assert.equal(requests.length,4)
  for (const headers of requests) {
    assert.equal(headers.cookie,undefined)
    assert.equal(headers.referer,undefined)
    assert.equal(headers.authorization,undefined)
  }
  console.log('PASS explicit credential-free PDF retrieval, original tab, wrong type, redirect and forged link')
},true)
