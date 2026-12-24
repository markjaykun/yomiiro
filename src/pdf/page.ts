import { digest } from '../reading/anchors'
import { position } from './position'
import { maxBytes, maxPages, maxText } from './limits'
import { validLayout, type PdfLayout } from './layout'
import { rasterSize } from './raster'

export class PdfPageLimitError extends Error {}

// Reading and hashing a File cannot be aborted midway. Serialize requests
// per reader so rapid replacements cannot start multiple full-size reads.
let idle = Promise.resolve()

export function renderPage(file:File, number:number, signal:AbortSignal, resume = false, target = 0) {
  const result = idle.then(() => render(file,number,signal,resume,target))
  idle = result.then(() => {},() => {})
  return result
}

async function render(file:File, number:number, signal:AbortSignal, resume = false, target = 0) {
  signal.throwIfAborted()
  if (!file.size || file.size > maxBytes) throw Error()
  const bytes = new Uint8Array(await file.arrayBuffer())
  signal.throwIfAborted()
  const hash = await crypto.subtle.digest('SHA-256',bytes)
  const identity = await digest('pdf:'+Array.from(new Uint8Array(hash),b => b.toString(16).padStart(2,'0')).join(''))
  if (resume) number = await position(identity)
  signal.throwIfAborted()
  const frame = document.createElement('iframe')
  frame.className = 'pdf-sandbox'
  frame.inert = true
  frame.tabIndex = -1
  frame.setAttribute('aria-hidden','true')
  frame.src = 'pdf-sandbox.html'
  const {port1,port2} = new MessageChannel()
  const deadline = AbortSignal.any([signal,AbortSignal.timeout(10000)])
  try {
    return await new Promise<{identity:string,number:number,pages:number,width:number,height:number,text:string,bitmap:ImageBitmap,layout:PdfLayout | null}>((resolve,reject) => {
      if (deadline.aborted) return reject(Error())
      deadline.onabort = () => reject(Error())
      port1.onmessageerror = () => reject(Error())
      port1.onmessage = ({data}) => {
        if (data === 'too-many-pages') return reject(new PdfPageLimitError())
        const {version,page,pages,width,height,text,bitmap,layout} = data ?? {}
        if (!(bitmap instanceof ImageBitmap)) return reject(Error())
        try {
          const raster = rasterSize(width,height,target)
          if (deadline.aborted || version !== 1 || page !== number ||
              !Number.isInteger(pages) || pages < number || pages > maxPages ||
              typeof text !== 'string' || text.length > maxText ||
              bitmap.width !== raster.width || bitmap.height !== raster.height ||
              (layout !== null && !validLayout(layout,text,width,height))) throw Error()
        } catch {
          bitmap.close()
          return reject(Error())
        }
        resolve({identity,number,pages,width,height,text,bitmap,layout})
      }
      frame.onload = () => frame.contentWindow?.postMessage({bytes,number,target},'*',[port2,bytes.buffer])
      document.body.append(frame)
    })
  } finally {
    deadline.onabort = null
    port1.close()
    frame.remove()
  }
}
