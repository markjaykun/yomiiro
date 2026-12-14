import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import PdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker&inline'

window.addEventListener('message', async (event) => {
  const [port] = event.ports
  if (
    event.source !== parent ||
    !port ||
    !event.origin.startsWith('chrome-extension://')
  )
    return
  const bytes = event.data
  if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > 64 * 1024) {
    port.postMessage(false)
    port.close()
    return
  }
  let worker: Worker | undefined
  try {
    worker = new PdfWorker()
    GlobalWorkerOptions.workerPort = worker
    const task = getDocument({
      data: bytes,
      useWorkerFetch: false,
      useWasm: false,
      useSystemFonts: true,
      disableFontFace: true,
      stopAtErrors: true,
    })
    const pdf = await task.promise
    const page = await pdf.getPage(1)
    const { items } = await page.getTextContent()
    const text = items.map((item) => ('str' in item ? item.str : '')).join('')
    let result: boolean | string = text === 'Yomiiro fixture'
    // Chrome can print the final character as Kangxi radical U+2F8A.
    // Report that difference without normalizing captured text.
    if (text === '読み色' || text === '読み\u2f8a') {
      const viewport = page.getViewport({ scale: 1 })
      if (viewport.width > 512 || viewport.height > 512) throw Error('Page budget')
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      await page.render({ canvas, viewport, intent: 'print' }).promise
      const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      const ink = pixels.data.some((value, i) => i % 4 === 0 && value < 100)
      if (ink) result = text === '読み色' ? 'exact' : 'radical-U+2F8A'
    }
    await task.destroy()
    port.postMessage(
      self.origin === 'null' &&
        !('runtime' in (Reflect.get(self, 'chrome') ?? {})) &&
        result,
    )
  } catch {
    port.postMessage(false)
  } finally {
    GlobalWorkerOptions.workerPort = null
    worker?.terminate()
    port.close()
  }
})
