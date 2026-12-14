import { getDocument, GlobalWorkerOptions, AnnotationMode } from 'pdfjs-dist'
import PdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker&inline'
import { maxBytes, maxPages, maxPixels, maxText } from './limits'

// One isolated parse per request. No URL, credentials or library channel.
window.addEventListener('message', async event => {
  const [port] = event.ports
  if (!port || event.source !== parent || !event.origin.startsWith('chrome-extension://') ||
      self.origin !== 'null' || 'runtime' in (Reflect.get(self,'chrome') ?? {})) return
  let worker: Worker | undefined
  try {
    const { bytes,number } = event.data
    if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > maxBytes ||
        !Number.isInteger(number) || number < 1 || number > maxPages) throw Error()
    worker = new PdfWorker()
    GlobalWorkerOptions.workerPort = worker
    const task = getDocument({data:bytes,useWorkerFetch:false,useWasm:false,useSystemFonts:true,
      disableFontFace:true,stopAtErrors:true,maxImageSize:maxPixels,canvasMaxAreaInBytes:maxPixels*4})
    task.onPassword = () => { void task.destroy(); port.postMessage(false) }
    const pdf = await task.promise
    if (pdf.numPages > maxPages || number > pdf.numPages) throw Error()
    const page = await pdf.getPage(number)
    const viewport = page.getViewport({scale:1})
    const width = Math.ceil(viewport.width), height = Math.ceil(viewport.height)
    if (!(width > 0 && height > 0 && width <= 4096 && height <= 4096 && width*height <= maxPixels)) throw Error()
    const {items} = await page.getTextContent()
    let text = ''
    for (const item of items) if ('str' in item) {
      text += item.str + (item.hasEOL ? '\n' : '')
      if (text.length > maxText) throw Error()
    }
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    await page.render({canvas,viewport,intent:'print',annotationMode:AnnotationMode.DISABLE}).promise
    const bitmap = await createImageBitmap(canvas)
    port.postMessage({bitmap,text,pages:pdf.numPages},[bitmap])
    await task.destroy()
  } catch { port.postMessage(false) }
  finally { worker?.terminate(); port.close() }
},{once:true})
