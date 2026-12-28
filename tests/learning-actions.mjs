import assert from 'node:assert/strict'
import { localized } from './ui-matrix.mjs'

export const answer = 'Two nearby vectors. <img src="https://fixture.invalid/private">'
export const next = 'How is distance measured?'
export const openSaved = page => page.getByRole('button',{name:localized('Explanations (1)','解説（1件）'),exact:true})
export async function saveAnswer(page) {
  await page.locator('article .learning-button').first().click()
  const fields = page.locator('dialog textarea')
  await fields.first().fill(answer)
  await fields.last().fill(next)
  const modifier = await page.evaluate(() => navigator.platform.startsWith('Mac') ? 'Meta' : 'Control')
  await fields.last().dispatchEvent('keydown',{key:'Enter',isComposing:true,metaKey:modifier==='Meta',ctrlKey:modifier==='Control'})
  assert.equal(await fields.count(),2)
  await fields.last().press(modifier+'+Enter')
  await openSaved(page).waitFor({timeout:5000})
  await openSaved(page).click()
  await page.getByText(next,{exact:true}).waitFor()
  assert.equal(await page.locator('dialog img').count(),0)
  await page.keyboard.press('Escape')
}

export async function deleteAnswer(page,filtered = false) {
  await openSaved(page).click()
  page.once('dialog',d => d.accept())
  await page.locator('dialog button.danger').click()
  await openSaved(page).waitFor({state:'detached',timeout:5000})
  if (!filtered) await page.locator('article .learning-button').first().waitFor()
}
