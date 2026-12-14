import assert from 'node:assert/strict'

// Simulate an unresponsive sandbox without changing the packaged reader.
export async function checkReaderTimeout(lab) {
  const reader = lab.frame({ url: /\/reader\.html$/ })
  await reader.evaluate(() => {
    // Drop the outgoing reply in this document only. Reload must restore it.
    MessagePort.prototype.postMessage = () => {}
  })
  const button = lab.locator('button')
  await button.click()
  await lab.waitForFunction(() => !document.querySelector('button').disabled)
  const output = lab.locator('pre')
  assert.match(await output.innerText(), /^FAIL +Sandboxed PDF text/m)
  await button.click()
  await lab.waitForFunction(() => !document.querySelector('button').disabled)
  const recovered = await output.innerText()
  assert.match(recovered, /^PASS +Sandboxed PDF text/m)
  assert.doesNotMatch(recovered, /FAIL/)
  console.log('PASS stalled reader timed out, reloaded and recovered')
}
