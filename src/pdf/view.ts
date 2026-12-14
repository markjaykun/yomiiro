import { t, uiLocale } from '../copy'
import { annotate, type PdfAnnotation } from './annotate'
import { button, el } from '../panel/ui'
import { renderPage } from './page'
import { maxBytes } from './limits'
import { hasFileAccess, localPdfUrl } from './reopen'

type Mode = 'text' | 'image'

const input = document.getElementById('file') as HTMLInputElement
const controls = document.getElementById('viewer-controls')!
const viewer = document.getElementById('viewer')!
const modes = document.getElementById('modes')!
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
const imageRegion = document.getElementById('image-region')!
const imageHeading = document.getElementById('image-heading')!
const text = document.getElementById('text')!
const canvas = document.querySelector('canvas')!
const passages = document.querySelector<HTMLDetailsElement>('#passage-rail')!
const annotationControls = [document.getElementById('capture')!,document.getElementById('passage-cards')!]
const feedback = document.getElementById('feedback')!
const report = (message:string) => { feedback.textContent = message }

document.documentElement.lang = uiLocale()
document.getElementById('heading')!.textContent = t('pdfPageViewer')
document.title = t('pdfPageViewer') + ' · Yomiiro'
document.getElementById('picker-text')!.textContent = t('chooseAPdf')
document.getElementById('warning')!.textContent = t('syntheticPdfsOnlyChooseA')
document.getElementById('drop-hint')!.textContent =
  t(location.hash === '#downloaded-copy' ? 'chooseDownloadedPdf' : 'dropPdfHint')
modes.setAttribute('aria-label',t('pdfViewMode'))
text.setAttribute('aria-label',t('selectablePdfText'))
nav.setAttribute('aria-label',t('pdfPages'))
previous.setAttribute('aria-label',t('previousPage'))
forward.setAttribute('aria-label',t('nextPage'))
pageNumber.setAttribute('aria-label',t('goToPage'))
document.getElementById('zoom')!.setAttribute('aria-label',t('pdfZoom'))
zoomOut.setAttribute('aria-label',t('zoomOut'))
zoomIn.setAttribute('aria-label',t('zoomIn'))
fitWidth.textContent = t('fitWidth')
imageHeading.textContent = t('pageImage')
document.getElementById('passages-heading')!.textContent = t('passagesAndNotes')
passages.querySelector('summary')!.textContent = t('passagesAndNotes')
const wide = matchMedia('(min-width: 960px)')
const sizeRail = () => { passages.open = wide.matches }
wide.addEventListener('change',sizeRail)
sizeRail()

const textToggle = button(t('text'),() => setMode('text',true))
textToggle.id = 'mode-text'
textToggle.type = 'button'
const imageToggle = button(t('pageImage'),() => setMode('image',true))
imageToggle.id = 'mode-image'
imageToggle.type = 'button'
modes.append(textToggle,imageToggle)

let active = new AbortController()
let pending:AbortController | undefined
let reopening:AbortController | undefined
let preferredMode:Mode = 'text'
let currentMode:Mode = 'text'
let hasText = false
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
  textToggle.disabled = unavailable || !hasText
  imageToggle.disabled = unavailable
  for (const control of annotationControls) control.inert = !!pending
}

function setZoom(index:number) {
  const percent = zoomSteps[index]
  if (percent === undefined) return
  zoomIndex = index
  pageWell.style.setProperty('--pdf-zoom',percent+'%')
  pageWell.style.setProperty('--text-zoom',String(percent/100))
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
  const target = currentMode === 'text' ? text : imageHeading
  target.focus({preventScroll:true})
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
    report(hasText ? '' : t('thisPageHasNoSelectable'))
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

function setMode(mode:Mode, userInitiated = false) {
  const wasTextHidden = text.hidden
  if (userInitiated) preferredMode = mode
  currentMode = hasText ? mode : 'image'
  textToggle.setAttribute('aria-pressed',String(currentMode === 'text'))
  imageToggle.setAttribute('aria-pressed',String(currentMode === 'image'))
  text.hidden = currentMode !== 'text' || !hasText
  imageRegion.hidden = currentMode !== 'image'
  annotation?.setCaptureVisible(currentMode === 'text' && hasText)
  if (wasTextHidden && !text.hidden && annotation) {
    const {signal} = active
    void annotation.refresh().catch(() => {
      if (!signal.aborted) report(t('couldntLoadSavedHighlightsFor'))
    })
  }
  if (userInitiated) (currentMode === 'text' ? textToggle : imageToggle).focus()
}

function clear() {
  pending?.abort()
  pending = undefined
  active.abort()
  annotation = undefined
  hasText = false
  current = undefined
  controls.hidden = true
  viewer.hidden = true
  text.hidden = true
  imageRegion.hidden = true
  position.textContent = ''
  syncPageNumber()
  text.replaceChildren()
  canvas.width = 0
  canvas.height = 0
  setZoom(fit)
  report('')
}

async function open(file:File, number:number, flip = false) {
  pending?.abort()
  if (!flip) {
    clear()
    preferredMode = 'text'
    sizeRail()
  }
  const next = new AbortController()
  pending = next
  const {signal} = next
  controls.hidden = false
  pageNumber.removeAttribute('aria-invalid')
  updateControls()
  report(t('readingPdfLocally'))
  try {
    const page = await renderPage(file,number,signal)
    signal.throwIfAborted()
    active.abort()
    active = next
    annotation = undefined
    canvas.width = page.bitmap.width
    canvas.height = page.bitmap.height
    canvas.getContext('2d')!.drawImage(page.bitmap,0,0)
    page.bitmap.close()
    pan.scrollLeft = 0
    current = {file,number,pages:page.pages}
    position.textContent = t('pagePosition',{current:number,total:page.pages})
    syncPageNumber()
    hasText = Boolean(page.text.trim())
    text.replaceChildren()
    if (hasText) for (const line of page.text.split('\n')) text.append(el('div',line))
    viewer.hidden = false
    setMode(hasText ? preferredMode : 'image',false)
    let message = hasText ? '' : t('thisPageHasNoSelectable')
    try {
      const result = await annotate(text,page.identity,number,signal,report,currentMode === 'text' && hasText)
      signal.throwIfAborted()
      annotation = result
    } catch {
      message = t('couldntLoadSavedHighlightsFor')
    }
    signal.throwIfAborted()
    pending = undefined
    updateControls()
    focusPage()
    report(message)
  } catch {
    if (!signal.aborted) {
      pending = undefined
      if (!flip) {
        clear()
        input.focus()
      } else {
        syncPageNumber()
        updateControls()
      }
      report(t('couldntOpenThisPdfCheck'))
    }
  }
}

function choose(file:File) {
  reopening?.abort()
  void open(file,1)
}

async function reopen(id:string) {
  const request = new AbortController()
  reopening = request
  const signal = AbortSignal.any([request.signal,AbortSignal.timeout(10000)])
  controls.hidden = false
  report(t('readingPdfLocally'))
  try {
    const value:unknown = await chrome.runtime.sendMessage({op:'takeLocalPdf',id})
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
        throw Error()
      }
      chunks.push(block.value.slice())
    }
    signal.throwIfAborted()
    await open(new File(chunks,'local.pdf',{type:'application/pdf'}),1)
  } catch {
    if (!request.signal.aborted) {
      clear()
      input.focus()
      report(t('couldntReopenPdf'))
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
const localTicket = /^#local=([a-f0-9-]{36})$/.exec(location.hash)?.[1]
if (localTicket) void reopen(localTicket)
