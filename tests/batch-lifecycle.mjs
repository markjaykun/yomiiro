import assert from 'node:assert/strict'
import { libraryTest } from './library-context.mjs'
import { localized } from './ui-matrix.mjs'

await libraryTest(async (page,context) => {
  const action = (tab,en,ja) => tab.getByRole('button',{name:localized(en,ja),exact:true})
  const modifier = await page.evaluate(() => navigator.platform.startsWith('Mac') ? 'Meta' : 'Control')
  await page.evaluate(() => {
    window.calls = []
    Object.defineProperty(navigator.clipboard,'writeText',{value:async text => {
      if (window.denied) throw Error()
      window.calls.push(text)
    }})
    chrome.tabs.create = async options => window.calls.push(options)
  })
  const copy = async (deny = false) => {
    await page.click('#ask-matches')
    await page.getByLabel(localized('Request structured explanations for import','取り込み用の構造化された解説を要求する')).check()
    await page.selectOption('#assistant','https://chatgpt.com')
    await action(page,'Preview exact text','書き出す文章を確認').click()
    const prompt = await page.locator('dialog pre').textContent()
    await page.evaluate(flag => { window.calls = []; window.denied = flag },deny)
    await action(page,'Copy and open','コピーして開く').click()
    if (deny) {
      await page.locator('dialog [role=status]').filter({hasText:/Copy failed|コピーに失敗/}).waitFor()
      assert.deepEqual(await page.evaluate(() => window.calls),[])
    } else {
      await page.waitForFunction(() => window.calls.length === 2)
      assert.deepEqual(await page.evaluate(() => window.calls),[prompt,{url:'https://chatgpt.com'}])
    }
    await page.keyboard.press('Escape')
    return prompt.split('\n').find(line => line.startsWith('Response contract: ')).slice(19)
  }
  const other = await context.newPage()
  await other.goto(page.url())
  const review = async (tab,json) => {
    await tab.click('#import-ai-response')
    const field = tab.locator('dialog textarea')
    await field.fill(json)
    await field.press(modifier+'+Enter')
  }
  const check = other.locator('dialog input[type=checkbox]')
  const rejectSave = async () => {
    await action(other,'Save selected explanations','選択した解説を保存').click()
    await other.locator('dialog [role=alert]').filter({hasText:/Nothing saved|保存されません/}).waitFor()
    await other.keyboard.press('Escape')
  }
  const first = await copy()
  for (let i=0;i<4;i++) await copy()
  const denied = await copy(true)
  await review(other,denied)
  await other.locator('dialog [role=alert]').filter({hasText:/Invalid response|回答の形式が無効/}).waitFor()
  await other.keyboard.press('Escape')
  await review(other,first)
  await other.waitForSelector('dialog input[type=checkbox]:focus')
  await check.check()
  const latest = await copy()
  await rejectSave()
  await review(other,latest)
  await check.check()
  await page.click('#import-ai-response')
  page.once('dialog',d => d.accept())
  await action(page,'Clear import references','取り込み用参照を削除').click()
  await page.locator('dialog [role=alert]').filter({hasText:/cleared|削除しました/}).waitFor()
  await rejectSave()
  await other.reload()
  await other.click('#nav-marks')
  await action(other,'Add explanation','解説を追加').waitFor()
  await page.keyboard.press('Escape')
  const current = await copy()
  await review(other,current)
  await check.check()
  await page.click('#new-note')
  await page.fill('dialog textarea','Synthetic concurrent edit')
  await action(page,'Save locally','ローカルに保存').click()
  await other.locator('dialog[open]').waitFor({state:'hidden'})
  await other.reload()
  await other.click('#nav-marks')
  await action(other,'Add explanation','解説を追加').waitFor()
  console.log('PASS clipboard denial, local retention, expiry and cross-tab clear')
})
