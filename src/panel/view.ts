import { tagEditor } from './tags'
import type { Action, View } from '../reading/protocol'
import { tags } from '../reading/library'
import { cards, cardState, recentAttached } from './cards'
import { button, el, group, row, t } from './ui'

const content = document.getElementById('content')!
const feedback = document.getElementById('feedback')!
const report = (text:string) => { if (feedback.textContent !== text) feedback.textContent = text }
const loading = t('Loading current page…','現在のページを読み込み中…')
const unavailable = t('Can’t read this page. Check access in Yomiiro’s popup.',
  'このページは読み取れません。Yomiiro のポップアップでアクセス権限を確認してください。')
document.getElementById('warning')!.textContent = t('Preview · Synthetic data only','開発版 · テストデータ専用')
let current: View | undefined
let state = cardState()
let child: string | undefined
let serial = 0
let busy = false
const send = async (action?:Action,version?:string) => chrome.runtime.sendMessage({
  op:'panel',child,windowId:(await chrome.windows.getCurrent()).id,action,version,
})
function manualNote() {
  const link = el('a',t('New document note','新しい文書メモ'))
  link.href = chrome.runtime.getURL('library.html')
  link.target = '_blank'
  link.rel = 'noopener'
  return link
}
function clear(message = unavailable) {
  ++serial
  child = undefined
  current = undefined
  state = cardState()
  content.replaceChildren()
  content.setAttribute('aria-busy',String(message === loading))
  if (message === unavailable) content.append(manualNote())
  report(message)
}
async function save(action:Action) {
  if (!current || busy) return
  const {version,binding} = current
  const active = document.activeElement
  active?.setAttribute('aria-busy','true')
  busy = true
  try {
    let result = await send(action,version)
    if (result?.displaced && action.op === 'capture') {
      if (!confirm(result.displaced + t(' annotated passages will be replaced. Move their notes to the document?',
        ' 件のメモ付き項目を置き換え、メモを文書に移しますか？'))) return
      result = await send({ ...action,confirmation:result.confirmation },version)
    }
    if (result !== true) throw Error()
    if (current?.binding !== binding) return
    let target:string | undefined
    if ((action.op === 'note' || action.op === 'delete') && state.note &&
        (action.op === 'note' || state.note.key === action.id)) {
      target = 'note-' + state.note.key
      state.note = undefined
    }
    if (action.op !== 'jump') {
      report(t('Updated locally','更新しました'))
      await load(target,true)
    }
  } catch {
    await load()
    if (current?.binding === binding)
      report(t('Couldn’t save. Your changes weren’t applied.','保存できませんでした。変更は適用されていません。'))
  } finally { busy = false; active?.removeAttribute('aria-busy') }
}
function render(view:View,target?:string) {
  const focused = document.activeElement
  const restore = content.contains(focused)
  const focusId = target ?? (restore ? focused?.id || focused?.closest('details')?.id : undefined)
  const selection = focused instanceof HTMLTextAreaElement ? [focused.selectionStart,focused.selectionEnd] as const : undefined
  const open = new Set(Array.from(content.querySelectorAll('details[open][id]'),d => d.id))
  const page = el('section')
  const heading = el('h1',t('Current page','現在のページ'))
  heading.id = 'current-page'
  heading.tabIndex = -1
  const host = el('small',view.site || t('Local HTML','ローカル HTML'))
  host.id = 'page-host'
  page.append(heading,host)
  const recent = recentAttached(view)
  if (recent) {
    const resume = button(t('Continue reading','読書を続ける'),() => save({op:'jump',id:recent}))
    resume.className = 'primary'
    resume.id = 'continue'
    const hint = el('small',t('Jumps to a recent highlight on this page.','このページの最近のハイライトに移動します。'))
    hint.id = 'continue-hint'
    resume.setAttribute('aria-describedby',hint.id)
    page.append(resume,hint)
  }
  const capture = el('section')
  if (!view.rows.some(r => r.type === 'highlight'))
    capture.append(el('h2',t('Make your first highlight','最初のハイライトを保存')),manualNote())
  capture.append(el('p',t('Select text, then choose a tag.','文章を選択し、タグを選んでください。')))
  const palette = el('div')
  palette.className = 'palette'
  for (const tag of tags(view.rows).filter(r => !r.archived)) {
    const swatch = button(tag.name,() => save({op:'capture',tag:tag.id}),tag.color)
    swatch.id = 'capture-' + tag.id
    if (view.singleKey && tag.shortcut) swatch.append(el('small',tag.shortcut))
    palette.append(swatch)
  }
  const undo = button(t('Undo','元に戻す'),() => save({op:'undo'}))
  undo.id = 'undo'
  undo.disabled = !view.undo
  const visibility = button(view.hidden ? t('Show page highlights','ページのハイライトを表示') :
    t('Hide page highlights','ページのハイライトを隠す'),() => save({op:'hide',value:!view.hidden}))
  visibility.id = 'highlight-visibility'
  capture.append(palette,row(undo,visibility))
  const tools = group(t('Page tools','ページのツール'))
  tools.id = 'page-tools'
  const editor = tagEditor(view,save)
  editor.id = 'tag-editor'
  tools.append(editor,
    button(view.embedded ? t('Return to page','親ページに戻る') : t('Read a permitted embedded frame','許可済みの埋め込みを読む'),() => {
      clear(loading)
      child = view.embedded ? undefined : 'open'
      void load('page-tools')
    }))
  if (view.site && !view.embedded) tools.append(button(t('Save title & link','タイトルとリンクを保存'),() => confirm(t(
    'Save this title and URL locally? Paths may contain private information. Credentials, queries and fragments are omitted.',
    'タイトルとリンクを保存しますか？パスに個人情報が含まれる場合があります。認証情報、クエリ、フラグメントは除外します。')) && save({op:'source'})))
  tools.append(button(t('Save snapshot','本文を保存'),() => confirm(t(
    'Replace any saved snapshot with visible text from this page? This may include unrelated text and miss unloaded content.',
    'このページの表示テキストで保存済みの本文を置き換えますか？無関係な内容が入り、未読込部分は含まれません。')) && save({op:'snapshot'})))
  content.replaceChildren(page,capture,cards(view,save,report,state),tools)
  content.setAttribute('aria-busy','false')
  for (const id of open) {
    const detail = document.getElementById(id)
    if (detail instanceof HTMLDetailsElement) detail.open = true
  }
  if (restore || target) {
    const element = focusId ? document.getElementById(focusId) : null
    const fallback = focusId?.includes('document') ? 'document-notes' : 'passages'
    const next = element instanceof HTMLDetailsElement ? element.querySelector('summary') :
      element?.matches(':disabled') ? null : element
    const destination = next ?? document.getElementById(fallback)
    destination?.focus()
    if (next instanceof HTMLTextAreaElement && selection) next.setSelectionRange(...selection)
  }
}
async function load(target?:string,force = false) {
  const request = ++serial
  try {
    const view:View = await send()
    if (serial !== request) return
    if (!view?.version && child) {
      clear(loading)
      await load(target)
      report(t('Allow both sites separately. Only one visible HTTPS frame is supported.',
        '両方のサイトを個別に許可してください。表示中の HTTPS フレームが1つの場合のみ対応します。'))
      return
    }
    if (!view?.version) return clear()
    child = view.embedded
    if (!force && view.version === current?.version && view.hidden === current.hidden &&
        view.undo === current.undo && view.singleKey === current.singleKey) return
    if (view.binding !== current?.binding) {
      state = cardState()
      report('')
    }
    current = view
    render(view,target)
  } catch { if (request === serial) clear() }
}
const changes = new BroadcastChannel('reading-view')
changes.onmessage = e => {
  if (e.data === 'clear') clear(loading)
  if (!busy || e.data === 'clear') void load()
}
chrome.tabs.onActivated.addListener(() => { clear(loading); void load() })
document.addEventListener('visibilitychange',() => { clear(loading); if (!document.hidden) void load() })
report(loading)
void load()
