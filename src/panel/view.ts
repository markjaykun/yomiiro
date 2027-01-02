import { t } from '../copy'
import { tagEditor } from './tags'
import type { Action, View } from '../reading/protocol'
import { tags } from '../reading/library'
import { cards, cardState, recentAttached, studyActions } from './cards'
import { button, el, group, row } from './ui'

const content = document.getElementById('content')!
const feedback = document.getElementById('feedback')!
const report = (text:string) => { if (feedback.textContent !== text) feedback.textContent = text }
const loading = t('loadingCurrentPage')
const unavailable = t('cantReadThisPageCheck')
document.getElementById('warning')!.textContent = t('sitesCanSeeHighlights')
let current: View | undefined
let state = cardState()
let child: string | undefined
let serial = 0
let busy = false
const send = async (action?:Action,version?:string) => chrome.runtime.sendMessage({
  op:'panel',child,windowId:(await chrome.windows.getCurrent()).id,action,version,
})
function manualNote() {
  const link = el('a',t('newDocumentNote'))
  link.href = chrome.runtime.getURL('library.html')
  link.target = '_blank'
  link.rel = 'noopener'
  return link
}
function clear(message = unavailable) {
  document.querySelector('dialog')?.close()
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
      if (!confirm(t('confirmMovingPassageNotes',{count:result.displaced}))) return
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
      report(t('updatedLocally'))
      await load(target,true)
    }
  } catch {
    await load()
    if (current?.binding === binding)
      report(t(action.op === 'capture' ? 'highlightSaveFailed'
        : action.op === 'snapshot' ? 'snapshotSaveFailed' : 'couldntSaveYourChangesWerent'))
  } finally { busy = false; active?.removeAttribute('aria-busy') }
}
function render(view:View,target?:string) {
  document.querySelector('dialog')?.close()
  const focused = document.activeElement
  const restore = content.contains(focused)
  const focusId = target ?? (restore ? focused?.id || focused?.closest('details')?.id : undefined)
  const selection = focused instanceof HTMLTextAreaElement ? [focused.selectionStart,focused.selectionEnd] as const : undefined
  const open = new Set(Array.from(content.querySelectorAll('details[open][id]'),d => d.id))
  const page = el('section')
  const heading = el('h1',t('currentPage'))
  heading.id = 'current-page'
  heading.tabIndex = -1
  const host = el('small',view.site || t('localHtml'))
  host.id = 'page-host'
  page.append(heading,host)
  const recent = recentAttached(view)
  if (recent) {
    const resume = button(t('continueReading'),() => save({op:'jump',id:recent}))
    resume.className = 'primary'
    resume.id = 'continue'
    const hint = el('small',t('jumpsToARecentHighlight'))
    hint.id = 'continue-hint'
    resume.setAttribute('aria-describedby',hint.id)
    page.append(resume,hint)
  }
  const capture = el('section')
  if (!view.rows.some(r => r.type === 'highlight'))
    capture.append(el('h2',t('makeYourFirstHighlight')),manualNote())
  capture.append(el('p',t('selectTextThenChooseA')))
  const palette = el('div')
  palette.className = 'palette'
  for (const tag of tags(view.rows).filter(r => !r.archived)) {
    const swatch = button(tag.name,() => save({op:'capture',tag:tag.id}),tag.color)
    swatch.id = 'capture-' + tag.id
    if (view.singleKey && tag.shortcut) swatch.append(el('small',tag.shortcut))
    palette.append(swatch)
  }
  const undo = button(t('undo'),() => save({op:'undo'}))
  undo.id = 'undo'
  undo.disabled = !view.undo
  const visibility = button(view.hidden ? t('showPageHighlights') :
    t('hidePageHighlights'),() => save({op:'hide',value:!view.hidden}))
  visibility.id = 'highlight-visibility'
  capture.append(palette,row(undo,visibility))
  const actions = studyActions(view,report)
  if (actions.childElementCount) capture.append(actions)
  const tools = group(t('pageTools'))
  tools.id = 'page-tools'
  const editor = tagEditor(view,save)
  editor.id = 'tag-editor'
  tools.append(editor,
    button(view.embedded ? t('returnToPage') : t('readAPermittedEmbeddedFrame'),() => {
      clear(loading)
      child = view.embedded ? undefined : 'open'
      void load('page-tools')
    }))
  if (view.site && !view.embedded) tools.append(button(t('saveTitleLink'),() => confirm(t('saveThisTitleAndUrl')) && save({op:'source'})))
  tools.append(button(t('saveSnapshot'),() => confirm(t('replaceAnySavedSnapshotWith')) && save({op:'snapshot'})))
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
      report(t('allowBothSitesSeparatelyOnly'))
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
