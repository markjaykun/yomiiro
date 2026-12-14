import { annotate, type PdfAnnotation } from './annotate'
import { button, el, t } from '../panel/ui'
import { renderPage } from './page'

type Mode = 'text' | 'image'

const input = document.getElementById('file') as HTMLInputElement
const toolbar = document.getElementById('toolbar')!
const modes = document.getElementById('modes')!
const nav = document.querySelector('nav')!
const imageRegion = document.getElementById('image-region')!
const imageHeading = document.getElementById('image-heading')!
const text = document.getElementById('text')!
const canvas = document.querySelector('canvas')!
const report = (message:string) => { document.getElementById('feedback')!.textContent = message }

document.getElementById('heading')!.textContent = t('Read a local PDF','ローカル PDF を読む')
document.title = t('Read a local PDF','ローカル PDF を読む') + ' · Yomiiro'
document.getElementById('picker-text')!.textContent = t('Choose a PDF','PDF を選択')
document.getElementById('warning')!.textContent = t(
  'Synthetic PDFs only · Choose a saved file up to 8 MiB and 100 pages. Check extracted text against the image.',
  'テスト用 PDF 専用 · 保存済みファイルを選択してください（8 MiB、100ページまで）。抽出した文章を画像と照合してください。')
modes.setAttribute('aria-label',t('PDF view mode','PDF の表示モード'))
text.setAttribute('aria-label',t('Selectable PDF text','選択可能な PDF テキスト'))
nav.setAttribute('aria-label',t('PDF pages','PDF ページ'))
imageHeading.textContent = t('Page image','ページ画像')

const textToggle = button(t('Text','テキスト'),() => setMode('text',true))
textToggle.id = 'mode-text'
textToggle.type = 'button'
const imageToggle = button(t('Page image','ページ画像'),() => setMode('image',true))
imageToggle.id = 'mode-image'
imageToggle.type = 'button'
modes.append(textToggle,imageToggle)

let active = new AbortController()
let pending:AbortController | undefined
let preferredMode:Mode = 'text'
let currentMode:Mode = 'text'
let hasText = false
let annotation:PdfAnnotation | undefined

function setMode(mode:Mode, userInitiated = false) {
  const wasTextHidden = text.hidden
  if (userInitiated) preferredMode = mode
  currentMode = hasText ? mode : 'image'
  textToggle.disabled = !hasText
  textToggle.setAttribute('aria-pressed',String(currentMode === 'text'))
  imageToggle.setAttribute('aria-pressed',String(currentMode === 'image'))
  text.hidden = currentMode !== 'text' || !hasText
  imageRegion.hidden = currentMode !== 'image'
  annotation?.setCaptureVisible(currentMode === 'text' && hasText)
  if (wasTextHidden && !text.hidden && annotation) {
    void annotation.refresh().catch(() => {
      if (!active.signal.aborted) report(t('Couldn’t load saved highlights for this page.','このページのハイライトを読み込めませんでした。'))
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
  text.removeAttribute('aria-describedby')
  imageRegion.removeAttribute('aria-describedby')
  toolbar.hidden = true
  text.hidden = true
  imageRegion.hidden = true
  nav.replaceChildren()
  text.replaceChildren()
  canvas.width = 0
  canvas.height = 0
  report('')
}

function setNavDisabled(disabled:boolean, number:number, pages:number) {
  const buttons = nav.querySelectorAll('button')
  if (buttons[0]) buttons[0].disabled = disabled || number === 1
  if (buttons[1]) buttons[1].disabled = disabled || number === pages
}

async function open(file:File, number:number, flip = false, prevNumber = 1, prevPages = 1) {
  pending?.abort()
  if (!flip) {
    clear()
    preferredMode = 'text'
  } else {
    setNavDisabled(true,prevNumber,prevPages)
  }
  const next = new AbortController()
  pending = next
  const {signal} = next
  report(t('Reading PDF locally…','PDF をローカルで読み込み中…'))
  try {
    const page = await renderPage(file,number,signal)
    signal.throwIfAborted()
    active.abort()
    active = next
    pending = undefined
    canvas.width = page.bitmap.width
    canvas.height = page.bitmap.height
    canvas.getContext('2d')!.drawImage(page.bitmap,0,0)
    page.bitmap.close()
    const previous = button(t('Previous page','前のページ'),() => void open(file,number-1,true,number,page.pages))
    previous.type = 'button'
    const forward = button(t('Next page','次のページ'),() => void open(file,number+1,true,number,page.pages))
    forward.type = 'button'
    previous.disabled = number === 1
    forward.disabled = number === page.pages
    const position = el('span',t(`Page ${number} of ${page.pages}`,`${page.pages} ページ中 ${number} ページ`))
    position.id = 'pagePosition'
    nav.replaceChildren(previous,position,forward)
    text.setAttribute('aria-describedby',position.id)
    imageRegion.setAttribute('aria-describedby',position.id)
    hasText = Boolean(page.text.trim())
    text.replaceChildren()
    if (hasText) for (const line of page.text.split('\n')) text.append(el('div',line))
    toolbar.hidden = false
    setMode(hasText ? preferredMode : 'image',false)
    try {
      annotation = await annotate(text,page.identity,number,signal,report,currentMode === 'text' && hasText)
    } catch {
      if (!signal.aborted) {
        annotation = undefined
        report(t('Couldn’t load saved highlights for this page.','このページのハイライトを読み込めませんでした。'))
      }
      return
    }
    signal.throwIfAborted()
    annotation.setCaptureVisible(currentMode === 'text' && hasText)
    ;(currentMode === 'text' ? text : imageHeading).focus()
    report(hasText ? '' : t(
      'This page has no selectable text. OCR isn’t available.',
      'このページには選択できるテキストがありません。OCR には対応していません。'))
  } catch {
    if (!signal.aborted) {
      pending = undefined
      if (!flip) {
        clear()
        input.focus()
      } else {
        setNavDisabled(false,prevNumber,prevPages)
      }
      report(t(
        'Couldn’t open this PDF. Check file size, page count or encryption.',
        'PDF を開けませんでした。ファイルの容量、ページ数、暗号化を確認してください。'))
    }
  }
}

input.onchange = () => {
  const file = input.files?.[0]
  input.value = ''
  if (file) void open(file,1,false)
}
addEventListener('pagehide',clear)
clear()
