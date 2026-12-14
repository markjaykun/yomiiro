import assert from 'node:assert/strict'

export const japanese = process.env.LAB_LOCALE?.toLowerCase().startsWith('ja') ?? false
export const localized = (en, ja) => japanese ? ja : en
export const longMixedText = 'Synthetic-reading-長い日本語の文章-Example📚'.repeat(12)

export async function namedAction(page, selector, en, ja, role = 'button') {
  const name = localized(en, ja)
  const control = page.locator(selector)
  assert.equal((await control.innerText()).trim(), name)
  assert.equal(await control.and(page.getByRole(role, {name, exact:true})).count(), 1)
}

export async function highlightCardSpacing(page, selector = '.highlight-card', reveal) {
  const viewport = page.viewportSize()
  try {
    for (const width of [320,1280]) {
      await page.setViewportSize({width,height:800})
      await reveal?.(width)
      const state = await page.locator(selector).first().evaluate(card => {
        const zones = [...card.children].filter(child => child.getClientRects().length)
        const rects = zones.map(child => child.getBoundingClientRect())
        const meta = zones[0]
        const quote = card.querySelector('blockquote')
        const style = getComputedStyle(card)
        return {
          padding: parseFloat(style.paddingTop),
          top: rects[0].top - card.getBoundingClientRect().top - parseFloat(style.borderTopWidth),
          gaps: rects.slice(1).map((rect,i) => rect.top - rects[i].bottom),
          rowGaps: [...card.querySelectorAll(':scope > .row, :scope > .line')].map(row => getComputedStyle(row).gap),
          metaMargin: [...meta.querySelectorAll('label')].map(label => getComputedStyle(label).marginBlock),
          metaFont: [getComputedStyle(meta).fontSize,getComputedStyle(meta).lineHeight],
          quoteFont: [getComputedStyle(quote).fontSize,getComputedStyle(quote).lineHeight],
          targets: [...card.querySelectorAll('button, summary, label:has(input[type=checkbox])')]
            .filter(control => control.getClientRects().length).map(control => control.getBoundingClientRect().height),
          overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        }
      })
      assert.equal(state.padding,width === 320 ? 12 : 16)
      assert.equal(state.top,state.padding)
      assert.ok(state.gaps.length >= 2 && state.gaps.every(gap => gap === 12), JSON.stringify(state.gaps))
      assert.ok(state.rowGaps.length && state.rowGaps.every(gap => gap === '8px'))
      assert.ok(state.metaMargin.every(margin => margin === '0px'))
      assert.deepEqual(state.metaFont,['13px','20px'])
      assert.deepEqual(state.quoteFont,['18px','30px'])
      assert.ok(state.targets.length && state.targets.every(height => height >= 44))
      assert.equal(state.overflow,false)
    }
  } finally {
    await page.setViewportSize(viewport)
  }
}

async function layout(page) {
  const state = await page.evaluate(() => {
    const width = document.documentElement.clientWidth
    const scope = document.querySelector('dialog[open]') ?? document
    const problems = Array.from(scope.querySelectorAll('button,summary,select')).flatMap(el => {
      if (!el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') return []
      const {left,right,height} = el.getBoundingClientRect()
      return left < -1 || right > width + 1 || height < 43.5 ||
        (el.tagName !== 'SELECT' && el.scrollWidth > el.clientWidth + 1)
        ? [{text:el.textContent, left,right,height, scroll:el.scrollWidth, client:el.clientWidth}] : []
    })
    return {width, scroll:document.documentElement.scrollWidth, problems}
  })
  assert.equal(state.scroll, state.width, 'document must not scroll horizontally')
  assert.deepEqual(state.problems, [], 'controls must fit and retain their target size')
}

export async function extensionLayoutMatrix(page) {
  assert.equal(await page.locator('html').getAttribute('lang'), localized('en','ja'))
  const modes = [
    {colorScheme:'light',forcedColors:'none'},
    {colorScheme:'dark',forcedColors:'none'},
    {colorScheme:'light',forcedColors:'active'},
  ]
  for (const width of [320,360,420,1280]) {
    await page.setViewportSize({width,height:800})
    for (const mode of modes) {
      await page.emulateMedia(mode)
      await layout(page)
    }
  }
  await page.emulateMedia(modes[0])
  await page.setViewportSize({width:640,height:800})
  const dpr = await page.evaluate(() => devicePixelRatio)
  const zoom = factor => page.evaluate(async value => {
    const tab = await chrome.tabs.getCurrent()
    await chrome.tabs.setZoom(tab.id,value)
    return chrome.tabs.getZoom(tab.id)
  },factor)
  try {
    assert.equal(await zoom(2),2)
    await page.waitForFunction(initial => devicePixelRatio === initial * 2,dpr)
    await layout(page)
  } finally {
    await zoom(1)
    await page.setViewportSize({width:1280,height:800})
  }
}
