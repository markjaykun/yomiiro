import { annotate } from './annotate'
import { button, el, t } from '../panel/ui'
import { renderPage } from './page'

const input = document.querySelector('input')!
const nav = document.querySelector('nav')!
const text = document.getElementById('text')!
const canvas = document.querySelector('canvas')!
const report = (message:string) => { document.getElementById('feedback')!.textContent = message }
document.getElementById('warning')!.textContent = t(
  'Synthetic PDFs only · Choose a saved file up to 8 MiB and 100 pages. Check extracted text against the image.',
  'テスト用 PDF 専用 · 保存済みファイルを選択してください（8 MiB、100ページまで）。抽出した文章を画像と照合してください。')
text.setAttribute('role','region')
text.setAttribute('aria-label',t('Selectable PDF text','選択可能な PDF テキスト'))
nav.setAttribute('aria-label',t('PDF pages','PDF ページ'))
document.querySelector('summary')!.textContent = t('Compare page image','ページ画像を確認')
let active = new AbortController()
function clear() {
  active.abort()
  text.removeAttribute('aria-describedby')
  nav.replaceChildren()
  text.replaceChildren()
  canvas.width = 0
  report('')
}
async function open(file:File,number:number) {
  clear()
  active = new AbortController()
  const {signal} = active
  report(t('Reading locally…','読み込み中…'))
  try {
    const page = await renderPage(file,number,signal)
    signal.throwIfAborted()
    canvas.width = page.bitmap.width
    canvas.height = page.bitmap.height
    canvas.getContext('2d')!.drawImage(page.bitmap,0,0)
    page.bitmap.close()
    const previous = button(t('Previous page','前のページ'),() => open(file,number-1))
    const next = button(t('Next page','次のページ'),() => open(file,number+1))
    previous.disabled = number === 1
    next.disabled = number === page.pages
    const position = el('span',number+' / '+page.pages)
    position.id = 'pagePosition'
    text.setAttribute('aria-describedby',position.id)
    nav.append(previous,position,next)
    for (const line of page.text.split('\n')) text.append(el('div',line))
    text.scrollTop = 0
    await annotate(text,page.identity,number,signal,report)
    if (document.activeElement === document.body || document.activeElement === input)
      (page.text.trim() ? text : document.querySelector('summary')!).focus()
    report(page.text.trim() ? '' : t('No selectable text. OCR is unavailable.','選択可能な文章がありません。OCR は未対応です。'))
  } catch {
    if (!signal.aborted) {
      clear()
      input.focus()
      report(t('Cannot read this PDF. Check file size, page limits or encryption.',
        'PDF を読み込めません。容量、ページ数、暗号化を確認してください。'))
    }
  }
}
input.onchange = () => {
  const file = input.files?.[0]
  input.value = ''
  if (file) void open(file,1)
}
addEventListener('pagehide',clear)
clear()
