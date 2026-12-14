import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'
import { highlightCardSpacing, localized } from './ui-matrix.mjs'

await exercise(async ({page,root,context}) => {
  const print = await context.newPage()
  await print.setContent('<p>Example</p><p style="break-before:page">Example</p>')
  const file = await print.pdf()
  await page.goto(root+'pdf.html')
  const load = async (buffer,name) => {
    await page.locator('input[type=file]').setInputFiles({name,mimeType:'application/pdf',buffer})
    await page.waitForSelector('.swatch')
  }
  await load(file,'private.pdf')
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
  for (let i=0;i<2;i++) {
    assert.equal(await page.locator('article').count(),0)
    await page.evaluate(() => {
      const node = document.querySelector('#text div').firstChild
      getSelection().setBaseAndExtent(node,0,node,7)
    })
    await page.locator('.swatch').nth(i).click()
    await page.waitForSelector('article')
    assert.equal(await persisted(),i+1)
    assert.equal(await page.evaluate(() => CSS.highlights.size),1)
    if (!i) {
      await highlightCardSpacing(page,'.highlight-card',async width => {
        if (width === 320) await page.locator('#passage-rail:not([open]) > summary').click()
      })
      await page.locator('article button[id^=note-]').click()
      await page.locator('article textarea').first().fill('Question?')
      await page.locator('article button[id^=save-note-]').click()
      await page.waitForSelector('article .passage-note')
      await page.locator('nav button').last().click()
      await page.getByText(/Page 2 of 2|2 ページ中 2 ページ/).waitFor()
      await page.waitForSelector('.swatch')
    }
  }
  await load(file,'renamed.pdf')
  assert.equal(await page.locator('article .passage-note').first().textContent(),'Question?')
  assert.equal(await page.evaluate(() => CSS.highlights.size),1)
  // Flip pages while in Page image mode, then return to Text mode and confirm saved highlight positions refresh without duplicating on re-capture.
  await page.click('#mode-image')
  await page.locator('nav button').last().click()
  await page.getByText(/Page 2 of 2|2 ページ中 2 ページ/).waitFor()
  await page.locator('nav button').first().click()
  await page.getByText(/Page 1 of 2|2 ページ中 1 ページ/).waitFor()
  await page.click('#mode-text')
  await page.waitForFunction(() => CSS.highlights.size === 1)
  await page.evaluate(() => {
    const node = document.querySelector('#text div').firstChild
    getSelection().setBaseAndExtent(node,0,node,7)
  })
  page.once('dialog',dialog => dialog.accept())
  await page.locator('.swatch').nth(1).click()
  await page.waitForFunction(() => document.querySelectorAll('article').length === 1 && CSS.highlights.size === 1)
  assert.equal(await page.locator('article').count(),1)
  await page.locator('article button[id^=note-]').last().click()
  await page.locator('article textarea').fill('Unsaved edit')
  await page.locator('article summary').click()
  page.once('dialog',dialog => dialog.accept())
  await page.locator('article details button.danger').click()
  await page.waitForSelector('article',{state:'detached'})
  assert.equal(await page.locator('#note-document').getAttribute('aria-disabled'),'false')
  await page.locator('#note-document').click()
  assert.equal(await page.locator('#draft-document').inputValue(),'')
  await load(Buffer.concat([file,Buffer.from('\n% changed')]),'renamed.pdf')
  assert.equal(await page.locator('article').count(),0)
  const beforeFailure = await persisted()
  await page.locator('.swatch').first().click()
  await page.getByRole('status').getByText(localized('Couldn’t save. Your changes weren’t applied.',
    '保存できませんでした。変更は適用されていません。'),{exact:true}).waitFor()
  assert.equal(await persisted(),beforeFailure)
  console.log('PASS PDF saves with one trusted swatch click; a failed capture saves nothing')
  console.log('PASS PDF page separation, repeated quotes, notes, renamed and changed bytes')
},false,true)
