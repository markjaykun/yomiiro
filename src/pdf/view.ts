import { position as rememberPage } from './position'
import { webFile } from './web'
import { t, uiLocale } from '../copy'
import { annotate, type PdfAnnotation } from './annotate'
import { PdfPageLimitError, renderPage } from './page'
import { largeBytes, maxBytes } from './limits'
import { hasFileAccess, localPdfUrl } from './reopen'
import { rasterSize } from './raster'
import { textLayer } from './text-layer'

const input = document.getElementById('file') as HTMLInputElement
const controls = document.getElementById('viewer-controls')!
const viewer = document.getElementById('viewer')!
const nav = document.querySelector('nav')!
const previous = document.querySelector<HTMLButtonElement>('#previous-page')!
const forward = document.querySelector<HTMLButtonElement>('#next-page')!
const pageNumber = document.querySelector<HTMLInputElement>('#page-number')!
const position = document.getElementById('pagePosition')!
const zoomOut = document.querySelector<HTMLButtonElement>('#zoom-out')!
const fitWidth = document.querySelector<HTMLButtonElement>('#fit-width')!
const zoomIn = document.querySelector<HTMLButtonElement>('#zoom-in')!
const pageWell = document.getElementById('page-well')!
const pan = document.getElementById('page-pan')!
const pageHeading = document.getElementById('page-heading')!
const text = document.getElementById('text')!
const fallback = document.querySelector<HTMLDetailsElement>('#text-fallback')!
const extracted = document.getElementById('extracted-text')!
const textMessage = document.getElementById('page-text-message')!
const readingOrder = document.getElementById('reading-order')!
const paint = document.getElementById('highlight-paint')!
const stage = document.getElementById('page-stage')!
const canvas = document.querySelector('canvas')!
const passages = document.querySelector<HTMLDetailsElement>('#passage-rail')!
const feedback = document.getElementById('feedback')!
const report = (message:string) => { feedback.textContent = message }

document.documentElement.lang = uiLocale()
document.getElementById('heading')!.textContent = t('pdfPageViewer')
document.title = t('pdfPageViewer') + ' · Yomiiro'
document.getElementById('picker-text')!.textContent = t('chooseAPdf')
document.getElementById('warning')!.textContent = t('chooseSavedPdf')
document.getElementById('drop-hint')!.textContent =
  t(location.hash === '#downloaded-copy' ? 'chooseDownloadedPdf' : 'dropPdfHint')
text.setAttribute('aria-label',t('pdfPageText'))
extracted.setAttribute('aria-label',t('pdfPageText'))
fallback.querySelector('summary')!.textContent = t('readExtractedPdfText')
nav.setAttribute('aria-label',t('pdfPages'))
previous.setAttribute('aria-label',t('previousPage'))
forward.setAttribute('aria-label',t('nextPage'))
pageNumber.setAttribute('aria-label',t('goToPage'))
document.getElementById('zoom')!.setAttribute('aria-label',t('pdfZoom'))
zoomOut.setAttribute('aria-label',t('zoomOut'))
zoomIn.setAttribute('aria-label',t('zoomIn'))
fitWidth.textContent = t('fitWidth')
document.getElementById('passages-heading')!.textContent = t('passagesAndNotes')
passages.querySelector('summary')!.textContent = t('passagesAndNotes')
const wide = matchMedia('(min-width: 960px)')
const sizeRail = () => { passages.open = wide.matches }
wide.addEventListener('change',sizeRail)
sizeRail()

let active = new AbortController()
let pending:AbortController | undefined
let reopening:AbortController | undefined
let annotation:PdfAnnotation | undefined
let current:{file:File, number:number, pages:number} | undefined
const zoomSteps = [50,75,100,125,150,175,200]
const fit = zoomSteps.indexOf(100)
let zoomIndex = fit

function updateControls() {
  const unavailable = !!pending || !current
  previous.disabled = unavailable || current?.number === 1
  forward.disabled = unavailable || current?.number === current?.pages
  pageNumber.disabled = unavailable
  zoomOut.setAttribute('aria-disabled',String(unavailable || zoomIndex === 0))
  zoomIn.setAttribute('aria-disabled',String(unavailable || zoomIndex === zoomSteps.length - 1))
  for (const control of [zoomOut,zoomIn,fitWidth]) control.disabled = unavailable
  fitWidth.setAttribute('aria-pressed',String(zoomIndex === fit))
  document.getElementById('study-actions')!.inert = !!pending
  document.getElementById('capture')!.inert = !!pending
  document.getElementById('passage-cards')!.inert = !!pending
}

function setZoom(index:number) {
  const percent = zoomSteps[index]
  if (percent === undefined) return
  zoomIndex = index
  pageWell.style.setProperty('--pdf-zoom',percent+'%')
  if (index <= fit) pan.scrollLeft = 0
  updateControls()
  return percent
}

function zoom(index:number, trigger:HTMLButtonElement) {
  if (pending || !current) return
  const percent = setZoom(index)
  if (percent === undefined) return
  trigger.focus({preventScroll:true})
  report(t('pdfZoomPosition',{percent}))
}

zoomOut.onclick = () => zoom(zoomIndex-1,zoomOut)
fitWidth.onclick = () => zoom(fit,fitWidth)
zoomIn.onclick = () => zoom(zoomIndex+1,zoomIn)

function focusPage() {
  pageHeading.focus({preventScroll:true})
  window.scrollTo(0,0)
}

function syncPageNumber() {
  pageNumber.value = current ? String(current.number) : ''
  pageNumber.removeAttribute('aria-invalid')
}

function goTo(number:number) {
  if (!current || pending) return
  if (number === current.number) {
    syncPageNumber()
    focusPage()
    report('')
  } else if (number >= 1 && number <= current.pages) {
    void open(current.file,number,true)
  }
}

previous.onclick = () => { if (current) goTo(current.number-1) }
forward.onclick = () => { if (current) goTo(current.number+1) }
pageNumber.onkeydown = event => {
  if (event.key !== 'Enter' || event.isComposing || !current || pending) return
  event.preventDefault()
  const value = pageNumber.value.trim().replace(/[０-９]/g,digit => String(digit.charCodeAt(0) - 0xff10))
  const number = Number(value)
  if (!/^\d+$/.test(value) || number < 1 || number > current.pages) {
    pageNumber.setAttribute('aria-invalid','true')
    report(t('enterPdfPage',{total:current.pages}))
    return
  }
  goTo(number)
}

function clear() {
  pending?.abort()
  pending = undefined
  active.abort()
  resolution = undefined
  annotation = undefined
  current = undefined
  controls.hidden = true
  viewer.hidden = true
  text.hidden = true
  fallback.hidden = true
  position.textContent = ''
  syncPageNumber()
  text.replaceChildren()
  extracted.replaceChildren()
  canvas.width = 0
  canvas.height = 0
  setZoom(fit)
  report('')
}

function targetWidth() {
  // Measure the grid before the first page is visible, including the notes rail.
  const hidden = viewer.hidden
  viewer.hidden = false
  const pixels = Math.ceil(stage.getBoundingClientRect().width * devicePixelRatio)
  viewer.hidden = hidden
  return pixels
}

type RenderedPage = Awaited<ReturnType<typeof renderPage>>

function draw(page:RenderedPage) {
  canvas.style.aspectRatio = page.width + ' / ' + page.height
  canvas.width = page.bitmap.width
  canvas.height = page.bitmap.height
  canvas.getContext('2d')!.drawImage(page.bitmap,0,0)
}

// Keep the current image while resizing. Only replace its pixels, never the
// selectable text, open note editor, focus, scroll position or saved marks.
function watchResolution(file:File, page:RenderedPage, signal:AbortSignal) {
  const {width,height,number,identity} = page
  let timer:number | undefined
  let refresh:AbortController | undefined
  function cancel() {
    clearTimeout(timer)
    refresh?.abort()
  }
  function schedule() {
    cancel()
    if (pending || signal.aborted) return
    const target = targetWidth()
    if (rasterSize(width,height,target).width === canvas.width) return
    const request = new AbortController()
    refresh = request
    timer = window.setTimeout(async () => {
      try {
        const next = await renderPage(file,number,request.signal,false,target)
        try {
          if (!request.signal.aborted && next.identity === identity &&
              next.width === width && next.height === height) draw(next)
        } finally { next.bitmap.close() }
      } catch {
        // A failed higher-resolution render leaves the readable page in place.
      }
    },150)
  }
  const observer = new ResizeObserver(schedule)
  observer.observe(stage)
  function watchDensity() {
    matchMedia('(resolution: '+devicePixelRatio+'dppx)').addEventListener('change',watchDensity,{once:true,signal})
    schedule()
  }
  watchDensity()
  signal.addEventListener('abort',() => {
    observer.disconnect()
    cancel()
  },{once:true})
  return {cancel,schedule}
}

let resolution:ReturnType<typeof watchResolution> | undefined

async function open(file:File, number:number, flip = false) {
  pending?.abort()
  if (!flip) {
    clear()
    sizeRail()
  }
  resolution?.cancel()
  annotation?.clear()
  const next = new AbortController()
  pending = next
  const {signal} = next
  controls.hidden = false
  pageNumber.removeAttribute('aria-invalid')
  updateControls()
  report(t(file.size > largeBytes ? 'readingLargePdf' : 'readingPdfLocally'))
  try {
    const page = await renderPage(file,number,signal,!flip,targetWidth())
    number = page.number
    if (signal.aborted) page.bitmap.close()
    signal.throwIfAborted()
    active.abort()
    active = next
    annotation = undefined
    try { draw(page) } finally { page.bitmap.close() }
    pan.scrollLeft = 0
    current = {file,number,pages:page.pages}
    position.textContent = t('pagePosition',{current:number,total:page.pages})
    pageHeading.textContent = position.textContent
    syncPageNumber()
    const hasText = Boolean(page.text.trim())
    text.replaceChildren()
    extracted.replaceChildren()
    text.hidden = !page.layout
    fallback.hidden = !hasText || !!page.layout
    fallback.open = false
    textMessage.textContent = !hasText ? t('thisPageHasNoSelectable') : page.layout ? '' : t('pdfAlignmentFailed')
    textMessage.hidden = !textMessage.textContent
    readingOrder.hidden = !hasText || !!page.layout?.order
    readingOrder.textContent = readingOrder.hidden ? '' : t('pdfReadingOrder')
    viewer.hidden = false
    const layer = textLayer(hasText ? page.text : '',page.layout,text,extracted,paint,stage,page.width,signal)
    let message = ''
    try {
      const result = await annotate(layer,pageWell,page.identity,number,signal,report,() => !pending)
      signal.throwIfAborted()
      annotation = result
      if (flip) await rememberPage(page.identity,number)
    } catch {
      message = t('couldntLoadSavedHighlightsFor')
    }
    signal.throwIfAborted()
    pending = undefined
    resolution = watchResolution(file,page,signal)
    updateControls()
    focusPage()
    report(message)
  } catch (error) {
    if (!signal.aborted) {
      pending = undefined
      if (!flip) {
        clear()
        input.focus()
      } else {
        syncPageNumber()
        resolution?.schedule()
        updateControls()
      }
      report(t(error instanceof PdfPageLimitError ? 'pdfTooManyPages' : 'couldntOpenThisPdfCheck'))
    }
  }
}

function rejectOversize() {
  clear()
  input.focus()
  report(t('pdfTooLarge'))
}

function choose(file:File) {
  reopening?.abort()
  document.querySelector('#drop-hint button')?.remove()
  if (file.size > maxBytes) return rejectOversize()
  void open(file,1)
}

async function reopen(id:string, web = false) {
  const request = new AbortController()
  reopening = request
  const signal = AbortSignal.any([request.signal,AbortSignal.timeout(web ? 60000 : 10000)])
  controls.hidden = false
  report(t('readingPdfLocally'))
  try {
    const value:unknown = await chrome.runtime.sendMessage({op:'takeLocalPdf',id})
    if (web) {
      if (!value || typeof value !== 'object' || !('tab' in value) || typeof value.tab !== 'number' ||
          !('documentId' in value) || typeof value.documentId !== 'string') throw Error()
      const file = await webFile(value.tab,value.documentId,signal)
      signal.throwIfAborted()
      const back = document.createElement('button')
      back.textContent = t('originalPdf')
      const {tab:tabId,documentId} = value
      back.onclick = async () => {
        try {
          await chrome.scripting.executeScript({target:{tabId,documentIds:[documentId]},func:()=>true})
          await chrome.tabs.update(tabId,{active:true})
        } catch { back.remove() }
      }
      document.getElementById('drop-hint')!.replaceChildren(back)
      await open(file,1)
      return
    }
    const url = typeof value === 'string' && localPdfUrl(value)
    if (!url || !await hasFileAccess()) throw Error()
    const response = await fetch(url,{signal,redirect:'error',credentials:'omit'})
    if (!response.ok || !response.body) throw Error()
    const reader = response.body.getReader()
    const chunks:BlobPart[] = []
    let size = 0
    while (true) {
      const block = await reader.read()
      if (block.done) break
      size += block.value.byteLength
      if (size > maxBytes) {
        await reader.cancel()
        if (!request.signal.aborted) rejectOversize()
        return
      }
      chunks.push(block.value)
    }
    signal.throwIfAborted()
    const file = new File(chunks,'local.pdf',{type:'application/pdf'})
    chunks.length = 0
    await open(file,1)
  } catch {
    if (!request.signal.aborted) {
      clear()
      input.focus()
      report(t(web ? 'webFailed' : 'couldntReopenPdf'))
    }
  } finally {
    reopening = undefined
    history.replaceState(null,'','pdf.html')
  }
}

input.onchange = () => {
  const file = input.files?.[0]
  input.value = ''
  if (file) choose(file)
}

const hasDraggedFiles = (event:DragEvent) => event.dataTransfer?.types.includes('Files')
let dragDepth = 0
addEventListener('dragenter',event => {
  if (!hasDraggedFiles(event)) return
  event.preventDefault()
  dragDepth++
  document.body.classList.add('drop-ready')
})
addEventListener('dragleave',event => {
  if (!hasDraggedFiles(event)) return
  dragDepth = Math.max(0,dragDepth - 1)
  if (!dragDepth) document.body.classList.remove('drop-ready')
})
addEventListener('dragover',event => {
  if (hasDraggedFiles(event)) {
    event.preventDefault()
    event.dataTransfer!.dropEffect = 'copy'
  } else if (event.dataTransfer?.types.includes('text/uri-list')) {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'none'
  }
})
addEventListener('drop',event => {
  dragDepth = 0
  document.body.classList.remove('drop-ready')
  if (event.dataTransfer?.types.includes('text/uri-list')) event.preventDefault()
  if (!hasDraggedFiles(event)) return
  event.preventDefault()
  const files = event.dataTransfer!.files
  const file = files[0]
  if (files.length !== 1 || !file || !(/\.pdf$/i.test(file.name) || file.type === 'application/pdf')) {
    report(t('dropOnePdf'))
    return
  }
  choose(file)
})
addEventListener('pagehide',() => {
  reopening?.abort()
  clear()
})
clear()
const ticket = /^#(local|web)=([a-f0-9-]{36})$/.exec(location.hash)
if (ticket?.[2]) void reopen(ticket[2],ticket[1] === 'web')
