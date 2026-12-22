import { maxBytes } from './limits'

// Runs in the original PDF's isolated world. The URL comes only from that
// document. Pull bounded chunks to stay below Chrome's JSON message limit.
async function pull(id:string, start:boolean, limit:number) {
  const state = globalThis as typeof globalThis & {
    pdfTransfer?: {id:string, next:()=>Promise<string>, cancel:()=>void}
  }
  if (!limit) {
    if (state.pdfTransfer?.id === id) state.pdfTransfer.cancel()
    return ''
  }
  if (!start) {
    if (state.pdfTransfer?.id !== id) throw Error()
    return state.pdfTransfer.next()
  }
  if (document.contentType !== 'application/pdf' || location.protocol !== 'https:' ||
      self !== top || location.origin === 'null') throw Error()
  state.pdfTransfer?.cancel()
  const controller = new AbortController()
  const cancel = () => {
    clearTimeout(timer)
    controller.abort()
    if (state.pdfTransfer?.id === id) delete state.pdfTransfer
  }
  const timer = setTimeout(cancel,60000)
  state.pdfTransfer = {id,cancel,next:async () => { throw Error() }}
  try {
    const response = await fetch(location.href,{
      signal:controller.signal, credentials:'omit', mode:'same-origin', redirect:'error',
      cache:'no-store', referrerPolicy:'no-referrer',
    })
    if (response.status !== 200 || !response.body ||
        response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/pdf' ||
        Number(response.headers.get('content-length')) > limit) throw Error()
    const stream = response.body.getReader({mode:'byob'})
    let total = 0
    const next = async () => {
      const block = await stream.read(new Uint8Array(512*1024),{min:512*1024})
      if (!block.value?.length) {
        cancel()
        return ''
      }
      const bytes = block.value
      total += bytes.length
      if (total > limit) throw Error()
      return (bytes as Uint8Array & {toBase64():string}).toBase64()
    }
    state.pdfTransfer = {id,next,cancel}
    return await next()
  } catch {
    clearTimeout(timer)
    cancel()
    throw Error()
  }
}

export async function webFile(tabId:number, documentId:string, signal:AbortSignal) {
  const id = crypto.randomUUID()
  const parts:Blob[] = []
  let size = 0
  const read = (limit:number) => chrome.scripting.executeScript({
    target:{tabId,documentIds:[documentId]}, world:'ISOLATED', func:pull,
    args:[id,parts.length === 0,limit],
  })
  const cancel = () => { void read(0).catch(() => {}) }
  signal.throwIfAborted()
  signal.addEventListener('abort',cancel,{once:true})
  try {
    for (;;) {
      const [frame] = await read(maxBytes)
      signal.throwIfAborted()
      if (frame?.frameId !== 0 || frame.documentId !== documentId || typeof frame.result !== 'string') throw Error()
      if (!frame.result) break
      const bytes = (Uint8Array as typeof Uint8Array & {fromBase64(s:string):Uint8Array<ArrayBuffer>}).fromBase64(frame.result)
      size += bytes.length
      if (!bytes.length || size > maxBytes) throw Error()
      parts.push(new Blob([bytes]))
    }
    if (!size) throw Error()
    return new File(parts,'web.pdf',{type:'application/pdf'})
  } catch {
    cancel()
    throw Error()
  } finally { signal.removeEventListener('abort',cancel) }
}
