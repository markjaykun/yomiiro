import { getDocument, GlobalWorkerOptions, AnnotationMode, type PDFDocumentLoadingTask } from 'pdfjs-dist'
import PdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker&inline'
import { maxBytes, maxPages, maxPixels } from './limits'
import { rasterSize } from './raster'
import { extract, measure } from './measure'

// One isolated parse per request. No URL, credentials or library channel.
window.addEventListener('message', async event => {
  const [port] = event.ports
  if (!port || event.source !== parent || !event.origin.startsWith('chrome-extension://') ||
      self.origin !== 'null' || 'runtime' in (Reflect.get(self,'chrome') ?? {})) return
  let worker: Worker | undefined
  let task: PDFDocumentLoadingTask | undefined
  let bitmap: ImageBitmap | undefined
  try {
    const { bytes,number,target = 0 } = event.data
    if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > maxBytes ||
        !Number.isInteger(number) || number < 1 || number > maxPages) throw Error()
    worker = new PdfWorker()
    GlobalWorkerOptions.workerPort = worker
    task = getDocument({data:bytes,useWorkerFetch:false,useWasm:false,useSystemFonts:true,
      disableFontFace:true,stopAtErrors:true,maxImageSize:maxPixels,canvasMaxAreaInBytes:maxPixels*4})
    task.onPassword = () => { void task?.destroy().catch(() => {}) }
    const pdf = await task.promise
    if (pdf.numPages > maxPages) {
      port.postMessage('too-many-pages')
      return
    }
    if (number > pdf.numPages) throw Error()
    const page = await pdf.getPage(number)
    const viewport = page.getViewport({scale:1})
    const width = Math.ceil(viewport.width), height = Math.ceil(viewport.height)
    const raster = rasterSize(width,height,target)
    const content = await page.getTextContent({includeMarkedContent:true})
    const extracted = extract(content)
    const {text} = extracted
    const layout = await measure(page,viewport,content,extracted)
    const canvas = document.createElement('canvas')
    canvas.width = raster.width
    canvas.height = raster.height
    const transform = [raster.width/width,0,0,raster.height/height,0,0]
    await page.render({canvas,viewport,transform,intent:'print',annotationMode:AnnotationMode.DISABLE}).promise
    bitmap = await createImageBitmap(canvas)
    port.postMessage({version:1,page:number,width,height,bitmap,text,pages:pdf.numPages,layout},[bitmap])
  } catch { port.postMessage(false) }
  finally {
    bitmap?.close()
    port.close()
    try { await task?.destroy() } finally { worker?.terminate() }
  }
},{once:true})
