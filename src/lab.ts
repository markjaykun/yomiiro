import { samplePdf } from './fixture'
import { seal, unseal, limit } from './backup'
import { checkMovedRange } from './anchor-fixture'

const button = document.querySelector('button')!
const output = document.querySelector('pre')!
const frame = document.querySelector('iframe')!

function checkPdf() {
  return new Promise<boolean>((resolve) => {
    const { port1, port2 } = new MessageChannel()
    const timer = setTimeout(() => {
      port1.close()
      // Dropping the sandbox also stops the dedicated parser worker.
      frame.src = 'reader.html'
      resolve(false)
    }, 8000)
    port1.onmessage = (event) => {
      clearTimeout(timer)
      port1.close()
      resolve(event.data === true)
    }
    // Sandboxed frames have opaque origins. Transfer only this generated sample.
    const sample = samplePdf()
    frame.contentWindow!.postMessage(sample, '*', [port2, sample.buffer])
  })
}

button.disabled = true
window.addEventListener('load', () => {
  button.disabled = false
})
button.onclick = async () => {
  button.disabled = true
  output.textContent = ''
  const report = (name: string, ok: boolean, start: number) => {
    output.textContent +=
      (ok ? 'PASS' : 'FAIL') +
      '  ' +
      name +
      ' · ' +
      Math.round(performance.now() - start) +
      ' ms\n'
  }
  try {
    let start = performance.now()
    report('Moved range / 10k chat bounds', await checkMovedRange(), start)
    start = performance.now()
    report('Sandboxed PDF text', await checkPdf(), start)
    start = performance.now()
    const payload = new Uint8Array(limit).fill(42)
    const password = crypto.randomUUID()
    const result = await unseal(await seal(payload, password), password)
    report(
      '8 MiB backup round trip',
      result.length === limit && result.every((v) => v === 42),
      start,
    )
  } catch {
    output.textContent += 'FAIL  Check interrupted'
  } finally {
    button.disabled = false
  }
}
