import { maxBytes, maxPages, maxPixels, maxText } from './limits'

export async function renderPage(file:File, number:number, signal:AbortSignal) {
  if (!file.size || file.size > maxBytes) throw Error()
  const bytes = new Uint8Array(await file.arrayBuffer())
  signal.throwIfAborted()
  const hash = await crypto.subtle.digest('SHA-256',bytes)
  const identity = Array.from(new Uint8Array(hash),b => b.toString(16).padStart(2,'0')).join('')
  signal.throwIfAborted()
  const frame = document.createElement('iframe')
  frame.hidden = true
  frame.src = 'pdf-sandbox.html'
  const {port1,port2} = new MessageChannel()
  const deadline = AbortSignal.any([signal,AbortSignal.timeout(10000)])
  try {
    return await new Promise<{identity:string,pages:number,text:string,bitmap:ImageBitmap}>((resolve,reject) => {
      deadline.onabort = () => reject(Error())
      port1.onmessageerror = () => reject(Error())
      port1.onmessage = ({data}) => {
        const {pages,text,bitmap} = data ?? {}
        if (!Number.isInteger(pages) || pages < number || pages > maxPages ||
            typeof text !== 'string' || text.length > maxText || !(bitmap instanceof ImageBitmap) ||
            bitmap.width * bitmap.height > maxPixels) return reject(Error())
        resolve({identity,pages,text,bitmap})
      }
      frame.onload = () => frame.contentWindow?.postMessage({bytes,number},'*',[port2,bytes.buffer])
      document.body.append(frame)
    })
  } finally {
    deadline.onabort = null
    port1.close()
    frame.remove()
  }
}
