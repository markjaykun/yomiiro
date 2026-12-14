import assert from 'node:assert/strict'

// Two injections in one isolated world emulate a lookup suspended while
// Chrome navigates or the page regenerates an answer. No page bridge.
export async function checkRouteRaces(lab, site) {
  const step = (begin) => lab.evaluate(async (start) => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    const [probe] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      args: [start],
      func: (begin) => {
        if (!begin) return globalThis.finishProbe?.() ?? false
        const url = location.href
        const entry = navigation.currentEntry.key
        const target = document.querySelector('p')
        let stale = false
        const invalidate = () => { stale = true }
        const observer = new MutationObserver(invalidate)
        observer.observe(target, { subtree: true, characterData: true, childList: true })
        navigation.addEventListener('currententrychange', invalidate)
        globalThis.finishProbe = () => {
          observer.disconnect()
          navigation.removeEventListener('currententrychange', invalidate)
          delete globalThis.finishProbe
          return !stale && target.isConnected && location.href === url &&
            navigation.currentEntry.key === entry
        }
        return true
      },
    })
    return probe.result
  }, begin)

  assert.equal(await step(true), true)
  assert.equal(await step(false), true)
  for (const change of [
    () => site.evaluate(() => {
      history.pushState(null, '', '/b')
      history.replaceState(null, '', '/a')
    }),
    () => site.evaluate(() => {
      const p = document.querySelector('p')
      p.textContent = 'regenerated'
      p.textContent = 'fixture'
    }),
    () => site.evaluate(() => {
      const p = document.querySelector('p')
      p.replaceWith(p.cloneNode(true))
    }),
    () => site.reload(),
  ]) {
    assert.equal(await step(true), true)
    await change()
    assert.equal(await step(false), false)
  }
  console.log('PASS stale work rejected after route reuse, edits, replacement and reload')
}
