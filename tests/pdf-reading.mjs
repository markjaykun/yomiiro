import { saveAnswer, deleteAnswer } from './learning-actions.mjs'
import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'
import { highlightCardSpacing, localized } from './ui-matrix.mjs'
import { pdfButton, selectPdf, selectPdfLine } from './pdf-selection.mjs'

await exercise(async ({page,root,context}) => {
  const print = await context.newPage()
  await print.setContent('<p>Example</p><p style="break-before:page">Example</p>')
  const file = await print.pdf()
  await print.close()
  await page.goto(root+'pdf.html')
  const load = async (buffer,name) => {
    await page.locator('input[type=file]').setInputFiles({name,mimeType:'application/pdf',buffer})
    await page.waitForFunction(() => document.activeElement?.id === 'page-heading')
  }
  await load(file,'private.pdf')
  const originalViewport = page.viewportSize()
  for (const width of [1280,320]) {
    await page.setViewportSize({width,height:800})
    await selectPdf(page)
    const placement = await page.evaluate(() => {
      const well = document.getElementById('page-well')
      const host = well.querySelector(':scope > div:not([id])')
      const palette = host?.getBoundingClientRect()
      const selected = getSelection().getRangeAt(0).getBoundingClientRect()
      const toolbar = document.getElementById('toolbar').getBoundingClientRect()
      const bounds = well.getBoundingClientRect()
      return {
        below: palette?.top - selected.bottom,
        toolbarGap: palette?.top - toolbar.bottom,
        inWell: palette?.left >= bounds.left && palette?.right <= bounds.right &&
          palette?.bottom <= bounds.bottom,
        inViewport: host?.checkVisibility({visibilityProperty:true}) && palette?.left >= 0 &&
          palette?.right <= document.documentElement.clientWidth && palette?.bottom <= innerHeight,
      }
    })
    assert.ok(placement.inWell && placement.inViewport && placement.toolbarGap >= 8 &&
      Math.abs(placement.below - 8) < 1,`${width}: ${JSON.stringify(placement)}`)
    const cdp = await context.newCDPSession(page)
    try {
      const {root} = await cdp.send('DOM.getDocument')
      const {nodeId} = await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:'#page-well > div:not([id])'})
      const {node} = await cdp.send('DOM.describeNode',{nodeId,pierce:true})
      const {object} = await cdp.send('DOM.resolveNode',{backendNodeId:node.shadowRoots[0].backendNodeId})
      const {result,exceptionDetails} = await cdp.send('Runtime.callFunctionOn',{
        objectId:object.objectId,returnByValue:true,functionDeclaration:function () {
          const swatches = [...this.querySelectorAll('.grid:not([hidden]) > .swatch')]
          const boxes = swatches.map(button => button.getBoundingClientRect())
          const split = swatches.flatMap((button,i) => {
            const text = button.firstChild
            const range = new Range()
            return [...text.data.matchAll(/\S+/gu)].flatMap(word => {
              range.setStart(text,word.index)
              range.setEnd(text,word.index+word[0].length)
              const [rect,...rest] = range.getClientRects()
              return !rect || rest.length || rect.left < boxes[i].left || rect.right > boxes[i].right ? [word[0]] : []
            })
          })
          const actions = [...this.querySelectorAll('.actions > button')].map(button => button.getBoundingClientRect())
          return {columns:new Set(boxes.map(box => box.left)).size,rows:new Set(boxes.map(box => box.top)).size,
            split,actionsOnOwnRow:actions.length === 2 && actions[0].top === actions[1].top &&
              actions[0].top >= Math.max(...boxes.map(box => box.bottom))}
        }.toString(),
      })
      assert.equal(exceptionDetails,undefined,JSON.stringify(exceptionDetails))
      assert.deepEqual(result.value,{columns:width === 320 ? 2 : 3,rows:width === 320 ? 3 : 2,
        split:[],actionsOnOwnRow:true})
    } finally { await cdp.detach() }
    await page.keyboard.press('Escape')
    await page.evaluate(() => getSelection().removeAllRanges())
  }
  await page.setViewportSize(originalViewport)
  const persisted = () => page.evaluate(async () => {
    const db = await new Promise(resolve => {
      const open = indexedDB.open('yomiiro')
      open.onsuccess = () => resolve(open.result)
    })
    return new Promise(resolve => {
      const get = db.transaction('rows').objectStore('rows').getAll()
      get.onsuccess = () => { db.close(); resolve(get.result.filter(row => row.type === 'highlight').length) }
    })
  })
  await page.locator('#text').focus()
  await page.evaluate(() => {
    const node = document.querySelector('#text span').firstChild
    getSelection().setBaseAndExtent(node,0,node,3)
  })
  await page.keyboard.press('Shift+ArrowRight')
  assert.equal(await page.evaluate(() => getSelection().toString()),'Exam')
  await page.evaluate(() => {
    document.addEventListener('keydown',event => {
      if (event.key !== '1') return
      const node = document.querySelector('#text span').firstChild
      getSelection().setBaseAndExtent(node,0,node,node.length)
    },{once:true})
  })
  await page.keyboard.press('1')
  await page.waitForSelector('#page-well > div:not([id])',{state:'detached'})
  assert.equal(await persisted(),0,'a changed shortcut selection must not save')
  await page.evaluate(() => {
    getSelection().removeAllRanges()
    window.scrollTo(0,0)
  })
  for (let i=0;i<2;i++) {
    assert.equal(await page.locator('article').count(),0)
    await selectPdf(page)
    assert.equal(await page.evaluate(() => getSelection().toString()),'Example')
    if (i) await page.keyboard.press('2')
    else await pdfButton(page,context,localized('Interesting idea','興味深い考え'))
    await page.waitForSelector('article')
    assert.equal(await persisted(),i+1)
    assert.equal(await page.locator('#highlight-paint > div').count(),1)
    if (!i) {
      await saveAnswer(page)
      await deleteAnswer(page)
      await page.locator('article').getByRole('button',{name:localized('Ask AI','AI に質問')}).click()
      await page.getByRole('button',{name:localized('Preview exact text','書き出す文章を確認')}).click()
      const prompt = await page.textContent('dialog pre')
      assert.equal(prompt.match(/Example/g)?.length,1)
      assert.doesNotMatch(prompt,/private.pdf|### Highlight 2/)
      await page.getByRole('button',{name:localized('Change options','設定を変更')}).click()
      await page.getByLabel(localized('Request structured explanations for import','取り込み用の構造化された解説を要求する')).check()
      await page.evaluate(() => { Object.defineProperty(navigator.clipboard,'writeText',{value:async () => {}}) })
      await page.getByRole('button',{name:localized('Preview exact text','書き出す文章を確認')}).click()
      await page.click('.ask-copy')
      const [library] = await Promise.all([context.waitForEvent('page'),
        page.locator('dialog').getByRole('button',{name:localized('Import AI response','AI 回答を取り込む')}).click()])
      await library.waitForSelector('dialog textarea:focus',{timeout:5000})
      assert.equal(library.url(),root+'library.html')
      await library.close()
      await page.keyboard.press('Escape')
      assert.equal(await persisted(),1)
      console.log('PASS a PDF question includes only the chosen saved passage')
      for (const percent of [100,125,150]) {
        if (percent > 100) await page.locator('#zoom-in').click()
        await page.waitForFunction(() => {
          const canvas = document.querySelector('canvas')
          return canvas.width === Math.ceil(canvas.getBoundingClientRect().width * devicePixelRatio)
        })
        await page.waitForFunction(() => {
          const node = document.querySelector('#text span').firstChild
          const range = new Range()
          range.selectNodeContents(node)
          const r = range.getBoundingClientRect()
          const p = document.querySelector('#highlight-paint div').getBoundingClientRect()
          return ['left','top','right','bottom'].every(key => Math.abs(r[key]-p[key]) < 1)
        })
        const ink = await page.locator('canvas').evaluate(canvas => {
          const raster = canvas.getBoundingClientRect()
          const paint = document.querySelector('#highlight-paint div').getBoundingClientRect()
          const x = Math.floor((paint.left-raster.left)/raster.width*canvas.width)
          const y = Math.floor((paint.top-raster.top)/raster.height*canvas.height)
          const w = Math.ceil(paint.width/raster.width*canvas.width)
          const h = Math.ceil(paint.height/raster.height*canvas.height)
          const ctx = canvas.getContext('2d')
          const count = data => data.reduce((n,v,i) => n+(i % 4 === 0 && v < 100 ? 1 : 0),0)
          return [count(ctx.getImageData(x,y,w,h).data),count(ctx.getImageData(x,y+h,w,h).data)]
        })
        assert.ok(ink[0] > 20 && ink[0] > 5*ink[1],String(ink))
      }
      await page.locator('#fit-width').click()
      await highlightCardSpacing(page,'.highlight-card',async width => {
        if (width === 320) await page.locator('#passage-rail:not([open]) > summary').click()
      })
      await page.locator('article button[id^=note-]').click()
      await page.locator('article textarea').first().fill('Question?')
      const cdp = await context.newCDPSession(page)
      try {
        const resize = async (width,deviceScaleFactor) => {
          await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:800+deviceScaleFactor,deviceScaleFactor,mobile:false})
          await page.waitForFunction(() => {
            const canvas = document.querySelector('canvas')
            return canvas.width === Math.ceil(canvas.getBoundingClientRect().width * devicePixelRatio)
          })
        }
        await resize(1104,1)
        await resize(1104,2)
        await resize(1050,2)
        for (let step=0;step<4;step++) await page.locator('#zoom-in').click()
        await page.waitForFunction(() => {
          const canvas = document.querySelector('canvas')
          return canvas.width*canvas.height > 3_990_000
        })
        assert.ok(await page.locator('canvas').evaluate(c => c.width*c.height <= 4_000_000))
        await page.locator('#fit-width').click()
        await resize(1050,2)
        assert.equal(await page.locator('article textarea').first().inputValue(),'Question?')
        assert.equal(await page.locator('#highlight-paint > div').count(),1)
        assert.equal(await persisted(),1)
      } finally {
        await cdp.send('Emulation.clearDeviceMetricsOverride')
        await cdp.detach()
      }
      console.log('PASS density changes, resizing and rapid zoom preserve the draft and saved mark')
      await page.locator('article button[id^=save-note-]').click()
      await page.waitForSelector('article .passage-note')
      await page.locator('nav button').last().click()
      await page.locator('#pagePosition').filter({hasText:/Page 2 of 2|2 ページ中 2 ページ/}).waitFor()
      await page.waitForFunction(() => document.activeElement?.id === 'page-heading')
    }
  }
  await load(file,'renamed.pdf')
  assert.equal(await page.locator('#page-number').inputValue(),'2')
  await page.locator('#previous-page').click()
  await page.locator('#highlight-paint > div').waitFor()
  console.log('PASS renamed annotated PDF resumes on its saved page')
  assert.equal(await page.locator('article .passage-note').first().textContent(),'Question?')
  assert.equal(await page.locator('#highlight-paint > div').count(),1)
  await page.locator('nav button').last().click()
  await page.locator('#pagePosition').filter({hasText:/Page 2 of 2|2 ページ中 2 ページ/}).waitFor()
  await page.locator('nav button').first().click()
  await page.locator('#pagePosition').filter({hasText:/Page 1 of 2|2 ページ中 1 ページ/}).waitFor()
  await page.locator('#highlight-paint > div').waitFor()
  await selectPdf(page)
  page.once('dialog',dialog => dialog.accept())
  await page.keyboard.press('2')
  // Both the old and replacement views have one mark. Wait for the new tag.
  await page.locator('article strong[id^=tag-]').filter({hasText:localized('Unclear','疑問')}).waitFor()
  assert.equal(await page.locator('.card-sections > section:last-child .passage-note').textContent(),'Question?')
  assert.equal(await page.locator('#highlight-paint > div').count(),1)
  assert.equal(await page.locator('article').count(),1)
  await page.locator('article button[id^=note-]').last().click()
  await page.locator('article textarea').fill('Unsaved edit')
  await page.locator('article summary').click()
  page.once('dialog',dialog => dialog.accept())
  await page.locator('article details button.danger').click()
  await page.waitForSelector('article',{state:'detached'})
  await page.locator('#note-document[aria-disabled="false"]').waitFor()
  await page.locator('#note-document').click()
  assert.equal(await page.locator('#draft-document').inputValue(),'')
  await load(Buffer.concat([file,Buffer.from('\n% changed')]),'renamed.pdf')
  assert.equal(await page.locator('article').count(),0)
  const beforeFailure = await persisted()
  await page.keyboard.press('1')
  assert.equal(await persisted(),beforeFailure)
  await load(file,'keyboard.pdf')
  const settings = await context.newPage()
  await settings.goto(root+'access.html')
  assert.equal(await settings.evaluate(() => chrome.runtime.sendMessage({op:'setSingleKey',value:false})),true)
  await settings.close()
  await page.locator('#text').focus()
  await page.evaluate(() => {
    const node = document.querySelector('#text span').firstChild
    getSelection().setBaseAndExtent(node,0,node,6)
  })
  await page.keyboard.press('Shift+ArrowRight')
  assert.equal(await page.evaluate(() => getSelection().toString()),'Example')
  const beforeKeyboard = await persisted()
  await page.keyboard.press('1')
  assert.equal(await persisted(),beforeKeyboard)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await page.locator('#highlight-paint > div').waitFor()
  assert.equal(await persisted(),beforeKeyboard+1)

  const synthetic = await context.newPage()
  await synthetic.setContent('<p>First line for continuous mode</p><p>Second line for continuous mode</p>')
  const continuous = await synthetic.pdf()
  await synthetic.close()
  await load(continuous,'continuous.pdf')
  await selectPdf(page,0,1)
  await page.getByText(localized('Select text within one line to save a highlight.',
    'ハイライトを保存するには、1 行内のテキストを選択してください。')).waitFor()
  assert.equal(await persisted(),beforeKeyboard+1)
  await page.evaluate(() => getSelection().removeAllRanges())
  await selectPdf(page)
  await pdfButton(page,context,localized('Keep color','同じ色で続ける'))
  await pdfButton(page,context,localized('Interesting idea','興味深い考え'))
  await page.locator('#highlight-paint > div').first().waitFor()
  // Paint can arrive before the save finishes and the toolbar accepts input.
  const idlePalette = page.locator('#page-well > div.pass-through')
  await idlePalette.waitFor()
  await selectPdf(page,1)
  await page.waitForFunction(() => document.querySelectorAll('#highlight-paint > div').length === 2)
  await idlePalette.waitFor()
  await page.evaluate(() => window.scrollBy(0,350))
  await page.waitForFunction(() => {
    const top = document.getElementById('toolbar').getBoundingClientRect().bottom
    const mark = document.querySelector('#highlight-paint > div:last-child').getBoundingClientRect()
    const host = document.querySelector('#page-well > div:not([id])')
    return mark.bottom < top && host?.checkVisibility({visibilityProperty:true}) &&
      host.getBoundingClientRect().top >= top + 7
  })
  await pdfButton(page,context,localized('End','終了'))
  await page.waitForSelector('#page-well > div:not([id])',{state:'detached'})
  await page.keyboard.press('Escape')
  assert.equal(await persisted(),beforeKeyboard+3)

  const wide = await context.newPage()
  await wide.setContent('<p style="font:32px monospace">' + 'W'.repeat(33) + 'target</p>')
  const wideFile = await wide.pdf({width:'800px',height:'600px'})
  await wide.close()
  await load(wideFile,'wide.pdf')
  await page.locator('#text').focus()
  await page.locator('#text > span').evaluate(run => {
    const node = run.firstChild
    getSelection().setBaseAndExtent(node,node.length-6,node,node.length-1)
  })
  await page.keyboard.press('Shift+ArrowRight')
  assert.equal(await page.evaluate(() => getSelection().toString()),'target')
  await pdfButton(page,context,localized('Interesting idea','興味深い考え'))
  const mark = page.locator('#highlight-paint > div')
  await mark.waitFor()
  for (let step = 0; step < 4; step++) await page.locator('#zoom-in').click()
  await page.waitForFunction(() => {
    const pan = document.getElementById('page-pan')
    return document.querySelector('#highlight-paint div').getBoundingClientRect().left > pan.getBoundingClientRect().right
  })
  await page.locator('article button[id^=jump-]').click()
  await page.waitForFunction(() => {
    const pan = document.getElementById('page-pan').getBoundingClientRect()
    const mark = document.querySelector('#highlight-paint div').getBoundingClientRect()
    return mark.left >= pan.left && mark.right <= pan.right
  })
  const short = await context.newPage()
  await short.setContent('<p style="font:24px sans-serif">A short page</p>')
  const shortFile = await short.pdf({width:'800px',height:'240px'})
  await short.close()
  await page.setViewportSize({width:320,height:630})
  await load(shortFile,'short.pdf')
  const beforePalette = await page.evaluate(() => document.documentElement.clientWidth)
  await selectPdf(page)
  await page.waitForFunction(() => document.documentElement.scrollHeight > innerHeight)
  // Overlay scrollbars leave the viewport width unchanged. Exercise the
  // same contraction explicitly when the platform does not supply it.
  if (await page.evaluate(() => document.documentElement.clientWidth) === beforePalette)
    await page.setViewportSize({width:305,height:630})
  await page.waitForFunction(before => document.documentElement.clientWidth < before,beforePalette)
  await page.waitForFunction(() => {
    const host = document.querySelector('#page-well > div:not([id])')
    const selected = getSelection().getRangeAt(0).getBoundingClientRect()
    return Math.abs(host.getBoundingClientRect().top - selected.bottom - 8) < 1
  })

  const resizeFixture = await context.newPage()
  const sample = localized(
    ['Reading in layers','A field guide to active reading','Record the idea before it fades.',
      'Ask one question about this passage.','Make the next step concrete.'],
    ['読書のフィールドガイド','読みながら考えを整理する','大切な考えを忘れる前に書き留める。',
      'この文章について質問を一つ考える。','次にすることを具体的に決める。'])
  await resizeFixture.setContent(`<html lang="${localized('en','ja')}"><style>
    @page{margin:48px}
    html{zoom:2}
    body{font:16px/1.5 Arial,sans-serif;color:#123625}
    h1{font-size:27px;margin:0}
    h2{font-size:17px;border-bottom:1px solid #687e72;padding-bottom:12px}
    p{margin:15px 0}
    </style><h1>${sample[0]}</h1><h2>${sample[1]}</h2>
    <p>${sample[2]}</p><p>${sample[3]}</p><p>${sample[4]}</p></html>`)
  const resizeFile = await resizeFixture.pdf({width:'864px',height:'640px',tagged:true})
  await resizeFixture.close()
  const preferences = await context.newPage()
  await preferences.goto(root+'access.html')
  assert.equal(await preferences.evaluate(() => chrome.runtime.sendMessage({op:'setSingleKey',value:true})),true)
  await preferences.close()
  await page.setViewportSize({width:1280,height:1040})
  await load(resizeFile,'short-resize.pdf')
  const expected = await selectPdfLine(page,sample[2])
  const selection = await page.evaluate(() => {
    const range = getSelection().getRangeAt(0)
    const fragments = [...document.querySelectorAll('#text > span')].flatMap(span => {
      const node = span.firstChild
      if (!range.intersectsNode(node)) return []
      const fragment = new Range()
      fragment.setStart(node,node === range.startContainer ? range.startOffset : 0)
      fragment.setEnd(node,node === range.endContainer ? range.endOffset : node.length)
      return [fragment.getBoundingClientRect().toJSON()]
    })
    return {quote:getSelection().toString(),fragments}
  })
  assert.equal(selection.quote,expected)
  await page.keyboard.press('1')
  const quote = page.locator('article blockquote')
  await quote.waitFor()
  if (localized(false,true)) {
    const highlight = await quote.evaluate(node => node.closest('article').id)
    const stored = await page.evaluate(id => new Promise((resolve,reject) => {
      const open = indexedDB.open('yomiiro')
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const db = open.result
        const get = db.transaction('rows').objectStore('rows').getAll()
        get.onerror = () => { db.close(); reject(get.error) }
        get.onsuccess = () => {
          db.close()
          resolve(get.result.find(row => row.type === 'segment' && row.highlight === id)?.quote)
        }
      }
    }),highlight)
    const library = await context.newPage()
    await library.goto(root+'library.html')
    await library.click('#nav-marks')
    await library.fill('input[type=search]','大切')
    const match = library.locator('article.mark')
    await match.waitFor()
    const search = await match.locator('blockquote').textContent()
    await match.locator('input').check()
    await library.click('#export')
    await library.locator('#export-options select').nth(1).selectOption('json')
    await library.click('#preview')
    const json = JSON.parse(await library.textContent('dialog pre'))
    const [exported] = json.documents.flatMap(doc => doc.highlights.flatMap(mark => mark.passages.map(p => p.quote)))
    await library.close()
    assert.deepEqual({stored,rail:await quote.textContent(),search,exported},
      {stored:sample[2],rail:sample[2],search:sample[2],exported:sample[2]})
    console.log('PASS Japanese PDF quotes use unified ideographs in storage, rail, search and export')
  }
  assert.equal(await quote.textContent(),selection.quote)
  const stats = page.locator('#passage-cards .passage-status-counts > span')
  assert.equal(await stats.count(),4)
  assert.deepEqual(await stats.evaluateAll(items => items.map(item => {
    const range = new Range()
    range.selectNodeContents(item)
    return range.getClientRects().length
  })),[1,1,1,1])
  const painted = await page.locator('#highlight-paint > div').evaluateAll(marks =>
    marks.map(mark => mark.getBoundingClientRect().toJSON()))
  assert.equal(painted.length,selection.fragments.length)
  for (const [i,fragment] of selection.fragments.entries()) {
    for (const edge of ['left','right','top','bottom'])
      assert.ok(Math.abs(painted[i][edge] - fragment[edge]) < 1,`painted fragment ${i} ${edge}`)
  }
  console.log('PASS the full selected quote and painted glyph ranges match')
  await page.locator('article button[id^=note-]').click()
  await page.locator('article textarea').fill('What should I try next?')
  await page.locator('article button[id^=save-note-]').click()
  await page.locator('.passage-note').waitFor()
  await selectPdfLine(page,sample[4])
  await page.keyboard.press('Escape')
  await page.setViewportSize({width:320,height:880})
  assert.equal(await page.locator('#pagePosition').evaluate(node => {
    const range = new Range()
    range.selectNodeContents(node)
    const [line,...rest] = range.getClientRects()
    return !!line && !rest.length && line.left >= 0 && line.right <= document.documentElement.clientWidth
  }),true)
  await page.evaluate(() => { getSelection().removeAllRanges(); window.scrollTo(0,0) })
  await selectPdfLine(page,sample[4])
  const gaps = await page.evaluate(async () => {
    const host = document.querySelector('#page-well > div:not([id])')
    const range = getSelection().getRangeAt(0)
    const gaps = []
    for (let i = 0; i < 8; i++) {
      await new Promise(resolve => requestAnimationFrame(resolve))
      gaps.push(host.getBoundingClientRect().top - range.getBoundingClientRect().bottom)
    }
    return gaps
  })
  assert.ok(gaps.every(gap => Math.abs(gap-8) < 1),`palette gaps after resizing short PDF: ${gaps}`)
  console.log('PASS PDF saves with one trusted swatch click or configured key; no selection saves nothing')
  console.log('PASS highlight paint matches the raster glyphs at fit and two zoom levels')
  console.log('PASS PDF palette sits below the selection and clears the toolbar at desktop and 320px')
  console.log('PASS opt-out Tab+Enter, multi-line rejection and Keep color save on trusted drag')
  console.log('PASS PDF page separation, repeated quotes, notes, renamed and changed bytes')
},false,true,true)
