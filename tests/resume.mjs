import assert from 'node:assert/strict'
import { libraryTest } from './library-context.mjs'

// Synthetic examples. A fresh reader only has the copied prompt.
for (const [quote,answer,next] of [
  ['An embedding represents text as a vector.', 'Similar phrases can have nearby vectors.', 'How is distance measured?'],
  ['Cosine similarity compares directions.', 'Scaling a vector leaves its direction unchanged.', 'What happens with a zero vector?'],
]) {
  const fields = ['Original question: Can you give an example?', 'Explanation: '+answer,
    'My attempt: I compared lengths.', 'Remaining question: '+next]
  const variants = ['',answer,fields.join('\n'),...fields.map((_,i) => fields.filter((_,j) => i!==j).join('\n')),next]
  for (const note of variants) {
    await libraryTest(async page => {
      await page.reload()
      await page.click('#nav-marks')
      await page.evaluate(() => Object.defineProperty(navigator.clipboard,'writeText',{
        value:async text => { window.copied = text },
      }))
      const start = performance.now()
      await page.getByRole('button',{name:'Ask AI',exact:true}).click()
      await page.locator('dialog textarea').fill('Help me continue. Identify my remaining question if given.')
      if (note) {
        await page.click('dialog summary')
        await page.locator('dialog details input').nth(2).check()
      }
      await page.getByRole('button',{name:'Preview exact text'}).click()
      const text = await page.textContent('dialog pre')
      assert.ok(text.includes(quote))
      assert.doesNotMatch(text,/canary|fixture.invalid/i)
      await page.locator('.ask-copy').click()
      await page.waitForFunction(() => !!window.copied)
      assert.equal(await page.evaluate(() => window.copied),text)
      assert.equal(text.includes(answer),note.includes(answer))
      assert.equal(text.includes(next),note.includes(next))
      console.log('variant',variants.indexOf(note),'actions',note ? 6 : 4,'ms',Math.round(performance.now()-start))
    },rows => {
      rows[3].quote = quote
      rows[3].end = quote.length
      rows[6].blocks[0].text = quote
      if (note) rows[4].text = note
    })
  }
}
