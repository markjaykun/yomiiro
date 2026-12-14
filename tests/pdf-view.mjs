import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'
import { extensionLayoutMatrix, localized, namedAction } from './ui-matrix.mjs'

await exercise(async ({page,root,context}) => {
  const print = await context.newPage()
  await print.setContent('<p>Example</p><p style="break-before:page">Example</p>')
  const file = await print.pdf()
  await print.setContent('<div style="width:80px;height:80px;background:black"></div>')
  const scan = await print.pdf({printBackground:true})
  await print.close()

  await page.goto(root+'pdf.html')
  const load = (buffer,name='secret.pdf') => page.locator('input[type=file]').setInputFiles({name,mimeType:'application/pdf',buffer})
  const jump = page.getByRole('textbox',{name:localized('Go to page','ページ番号を入力')})
  const previous = page.getByRole('button',{name:localized('Previous page','前のページ')})
  const next = page.getByRole('button',{name:localized('Next page','次のページ')})
  const zoomOut = page.getByRole('button',{name:localized('Zoom out','縮小')})
  const zoomIn = page.getByRole('button',{name:localized('Zoom in','拡大')})
  const fitWidth = page.getByRole('button',{name:localized('Fit width','幅に合わせる')})
  const rail = page.locator('#passage-rail')
  const title = localized('Passages and notes','ハイライトとメモ')
  const page1 = page.getByText(localized('Page 1 of 2','2 ページ中 1 ページ'),{exact:true})
  const page2 = page.getByText(localized('Page 2 of 2','2 ページ中 2 ページ'),{exact:true})
  const at = id => page.waitForFunction(id => document.activeElement?.id === id,id)
  await page.getByRole('heading',{name:localized('PDF page viewer','PDF ページビューアー')}).waitFor()
  assert.equal(await page.locator('html').getAttribute('lang'),localized('en','ja'))
  assert.equal(await page.locator('#picker-text').textContent(),localized('Choose a PDF','PDF を選択'))
  assert.equal(await jump.isVisible(),false)
  assert.equal(await rail.isVisible(),false)
  await load(file)
  await page.waitForSelector('#text div')
  assert.equal(await page.innerText('#text'),'Example')
  const region = page.getByRole('region',{name:/Selectable PDF text|選択可能な PDF/})
  await region.waitFor()
  await page.waitForFunction(() => document.activeElement?.id === 'text')
  assert.equal(await page.getAttribute('#mode-text','aria-pressed'),'true')
  assert.equal(await page.getAttribute('#mode-image','aria-pressed'),'false')
  assert.equal(await page.locator('#capture-panel').isVisible(),true)
  assert.equal(await page.locator('#image-region').isVisible(),false)
  await namedAction(page,'#mode-image','Page image','ページ画像')
  await extensionLayoutMatrix(page)

  await page.setViewportSize({width:960,height:800})
  await page.getByRole('heading',{name:title,exact:true}).waitFor()
  await page.waitForFunction(() => document.querySelector('#passage-rail').open)
  assert.equal(await rail.locator('summary').isVisible(),false)
  assert.equal(await page.locator('#passages').evaluate(node => getComputedStyle(node).fontWeight),'400')
  assert.deepEqual(await page.locator('#viewer').evaluate(node => [
    node.lastElementChild.getBoundingClientRect().width,
    node.lastElementChild.getBoundingClientRect().left - node.firstElementChild.getBoundingClientRect().right,
  ]),[280,16])
  await page.setViewportSize({width:320,height:640})
  await page.waitForFunction(() => !document.querySelector('#passage-rail').open)
  assert.equal(await rail.locator('summary').textContent(),title)
  assert.equal(await page.locator('#passage-cards').isVisible(),false)
  assert.equal(await rail.locator('summary:focus-visible').count(),0)
  await rail.locator('summary').click()
  assert.equal(await rail.evaluate(node => node.open),true)
  assert.equal(await rail.locator('summary:focus-visible').count(),0)
  await rail.locator('summary').click()
  await rail.locator('summary').press('Enter')
  assert.equal(await rail.locator('summary:focus-visible').count(),1)
  assert.equal(await page.locator('#passage-cards').isVisible(),true)
  assert.equal(await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map(node => node.id)
    return ids.length === new Set(ids).size
  }),true)
  await rail.locator('summary').press('Enter')
  assert.equal(await rail.evaluate(node => node.open),false)
  assert.equal(await page.locator('#zoom').evaluate(node =>
    node.getBoundingClientRect().top > node.previousElementSibling.getBoundingClientRect().bottom),true)
  const overflow320 = await page.evaluate(() => ({
    docOverflow: document.documentElement.scrollWidth > window.innerWidth,
    textOverflow: getComputedStyle(document.getElementById('text')).overflowY,
  }))
  assert.equal(overflow320.docOverflow,false)
  assert.notEqual(overflow320.textOverflow,'auto')
  await page.setViewportSize({width:1280,height:800})

  assert.equal(await previous.isDisabled(),true)
  assert.equal(await next.isEnabled(),true)
  await page.locator('#file').focus()
  for (const id of ['page-number','next-page','zoom-out','fit-width','zoom-in','mode-text','mode-image','text']) {
    await page.keyboard.press('Tab')
    await at(id)
  }
  const invalid = page.getByText(localized('Enter a page from 1 to 2.','1 から 2 までのページ番号を入力してください。'),{exact:true})
  for (const value of ['','3','1.5','1e0']) {
    await jump.fill(value)
    assert.equal(await invalid.isVisible(),false)
    await jump.press('Enter')
    await invalid.waitFor()
    assert.equal(await jump.getAttribute('aria-invalid'),'true')
    assert.equal(await page1.isVisible(),true)
    await at('page-number')
    await jump.fill('1')
    await jump.press('Enter')
    await at('text')
  }
  await jump.fill(localized('2','２'))
  assert.equal(await page1.isVisible(),true)
  await jump.press('Enter')
  await page2.waitFor()
  await at('text')
  assert.equal(await next.isDisabled(),true)
  assert.equal(await jump.getAttribute('aria-invalid'),null)
  assert.equal(await jump.inputValue(),'2')
  await previous.press('Enter')
  await page1.waitFor()
  await at('text')
  await page.locator('nav button').last().press('Enter')
  await page.getByText(/Page 2 of 2|2 ページ中 2 ページ/).waitFor()
  await page.waitForFunction(() => document.activeElement?.id === 'text')
  assert.equal(await region.getAttribute('aria-describedby'),'pagePosition')

  await page.click('#mode-image')
  assert.equal(await page.getAttribute('#mode-image','aria-pressed'),'true')
  assert.equal(await page.getAttribute('#mode-text','aria-pressed'),'false')
  assert.equal(await page.evaluate(() => document.activeElement?.id),'mode-image')
  assert.equal(await page.locator('#image-region').isVisible(),true)
  assert.equal(await page.locator('#capture-panel').isVisible(),false)
  assert.equal(await page.locator('#text').isVisible(),false)
  const imageOutline = () => page.locator('#image-region').evaluate(node => {
    const {outlineStyle,outlineWidth,outlineOffset} = getComputedStyle(node)
    return [outlineStyle,outlineWidth,outlineOffset]
  })
  assert.equal((await imageOutline())[0],'none')

  await page.locator('nav button').first().press('Enter')
  await page.getByText(/Page 1 of 2|2 ページ中 1 ページ/).waitFor()
  assert.equal(await page.getAttribute('#mode-image','aria-pressed'),'true')
  await page.waitForFunction(() => document.activeElement?.id === 'image-heading')
  assert.deepEqual(await imageOutline(),['solid','2px','2px'])
  await page.emulateMedia({forcedColors:'active'})
  assert.deepEqual(await imageOutline(),['solid','2px','2px'])
  await page.emulateMedia({forcedColors:'none'})

  await page.setViewportSize({width:320,height:640})
  assert.deepEqual(await page.locator('#image-region').evaluate(region => {
    const toolbar = document.querySelector('#toolbar').getBoundingClientRect()
    return {
      atTop: window.scrollY === 0,
      toolbarGap: toolbar.top - document.querySelector('#drop-hint').getBoundingClientRect().bottom,
      imageGap: region.querySelector('canvas').getBoundingClientRect().top - toolbar.bottom,
      headingWidth: region.querySelector('h2').getBoundingClientRect().width,
    }
  }),{atTop:true,toolbarGap:8,imageGap:16,headingWidth:1})
  await page.getByRole('region',{name:localized('Page image','ページ画像'),exact:true}).waitFor()
  const canvasRatio = () => page.locator('canvas').evaluate(node => node.getBoundingClientRect().width / node.parentElement.clientWidth)
  const zoom = async (control, id, percent) => {
    await control.click()
    await at(id)
    assert.equal(await canvasRatio(),percent/100)
    assert.equal(await fitWidth.getAttribute('aria-pressed'),String(percent === 100))
    assert.equal(await page.locator('#feedback').textContent(),
      localized(`Zoom: ${percent}% of fit width`,`拡大率：幅に合わせた表示の ${percent}%`))
  }
  assert.equal(await canvasRatio(),1)
  assert.equal(await fitWidth.getAttribute('aria-pressed'),'true')
  for (const percent of [75,50]) await zoom(zoomOut,'zoom-out',percent)
  assert.equal(await zoomOut.isDisabled(),true)
  for (const percent of [75,100,125,150,175,200]) await zoom(zoomIn,'zoom-in',percent)
  assert.equal(await zoomIn.isDisabled(),true)
  assert.deepEqual(await page.locator('#page-pan').evaluate(node => {
    node.scrollLeft = 500
    window.scrollTo(0,500)
    return {
      pan: node.scrollLeft > 0,
      scroll: window.scrollY > 0,
      sticky: document.querySelector('#toolbar').getBoundingClientRect().top === 0,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }
  }),{pan:true,scroll:true,sticky:true,overflow:false})
  await page.setViewportSize({width:320,height:200})
  assert.ok(await page.locator('#toolbar').evaluate(toolbar => {
    window.scrollTo(0,500)
    return toolbar.getBoundingClientRect().bottom < 0
  }))
  await page.setViewportSize({width:320,height:640})
  await zoom(fitWidth,'fit-width',100)
  assert.equal(await page.locator('#page-pan').evaluate(node => node.scrollLeft),0)
  await page.setViewportSize({width:1280,height:800})

  await page.click('#mode-text')
  assert.equal(await page.evaluate(() => document.activeElement?.id),'mode-text')
  assert.equal(await page.locator('#capture-panel').isVisible(),true)

  assert.doesNotMatch(await page.content(),/secret.pdf/)

  const data = await page.evaluateHandle(bytes => {
    const transfer = new DataTransfer()
    transfer.items.add(new File([new Uint8Array(bytes)],'private-drop.PDF',{type:'application/pdf'}))
    return transfer
  },[...file])
  await jump.fill('2')
  await jump.press('Enter')
  await page2.waitFor()
  await at('text')
  await page.locator('main').dispatchEvent('dragenter',{dataTransfer:data})
  assert.equal(await page.locator('body').evaluate(node => node.classList.contains('drop-ready')),true)
  await page.locator('main').dispatchEvent('dragleave',{dataTransfer:data})
  assert.equal(await page.locator('body').evaluate(node => node.classList.contains('drop-ready')),false)
  await page.locator('main').dispatchEvent('dragenter',{dataTransfer:data})
  await page.locator('main').dispatchEvent('drop',{dataTransfer:data,cancelable:true})
  await page1.waitFor()
  await at('text')
  assert.equal(await page.locator('body').evaluate(node => node.classList.contains('drop-ready')),false)
  assert.doesNotMatch(await page.content(),/private-drop.PDF/)

  await data.evaluate(transfer => transfer.items.add(new File(['invalid'],'extra.pdf',{type:'application/pdf'})))
  await page.locator('main').dispatchEvent('drop',{dataTransfer:data,cancelable:true})
  await page.getByText(localized('Drop one PDF at a time.','PDF は一度に 1 ファイルだけドロップしてください。')).waitFor()
  assert.equal(await page1.isVisible(),true)
  await data.evaluate(transfer => transfer.items.remove(0))
  await page.locator('main').dispatchEvent('drop',{dataTransfer:data,cancelable:true})
  await page.getByRole('status').getByText(/Couldn’t open this PDF|PDF を開けませんでした/).waitFor()
  await at('file')
  await data.dispose()

  await load(scan)
  await page.getByText(/This page has no selectable text|このページには選択できるテキストがありません/).waitFor()
  assert.equal(await page.getAttribute('#mode-image','aria-pressed'),'true')
  assert.equal(await page.isDisabled('#mode-text'),true)
  assert.equal(await page.locator('#capture-panel').isVisible(),false)
  await page.waitForFunction(() => document.activeElement?.id === 'image-heading')

  for (const bad of [Buffer.from('invalid'),Buffer.alloc(8*1024*1024+1)]) {
    await load(bad)
    await page.getByText(localized('Couldn’t open this PDF. Check file size, page count or encryption.',
      'PDF を開けませんでした。ファイルの容量、ページ数、暗号化を確認してください。'),{exact:true}).waitFor()
    assert.equal(await page.locator('iframe, #text div').count(),0)
    assert.equal(await page.evaluate(() => document.activeElement?.id),'file')
  }
  await page.evaluate(() => {
    const Channel = MessageChannel
    window.MessageChannel = class {
      port1 = new Channel().port1
      port2 = new Channel().port2
    }
  })
  await load(file)
  await page.waitForSelector('iframe',{state:'attached'})
  for (const control of [previous,jump,next,zoomOut,fitWidth,zoomIn]) {
    assert.equal(await control.isVisible(),true)
    assert.equal(await control.isDisabled(),true)
  }
  await page.getByText(/Couldn’t open this PDF|PDF を開けませんでした/).waitFor({timeout:16000})
  assert.equal(await page.locator('iframe').count(),0)
  console.log('PASS stalled sandbox termination')
  console.log('PASS opt-in PDF modes, navigation, image-only, malformed and oversized file cleanup')
  console.log('PASS sticky PDF toolbar, localized page jump and zoom, isolated panning, and responsive Passages rail')
  console.log('PASS local PDF drop, drag target, multiple files rejected and malformed file cleanup')
})
