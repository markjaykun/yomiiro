import { enterKeys, onEnter, shortcut } from './shortcuts'
import { learningButton } from './learning-ui'
import { importResponse } from './batch-ui'
import { ask } from './ask'
import { t,uiLocale } from '../copy'
import { meta } from '../reading/edit'
import { digest } from '../reading/anchors'
import { modal } from './ui'
import { disclose } from './disclose'
import { settings } from './prompts'
import { tools,bulk,type Commit } from './manage'
import { organize } from './organize'
import { serialize } from '../library/payload'
import { limit } from '../backup'
import { read, replace, type Snapshot } from '../library/database'
import { catalog, group, type Catalog, type Filter } from './catalog'
import { clearFilters,kinds,searchLabel,showFilters } from './filters'
import { dailyReview } from './daily-ui'
import { byId,button,dialog,el,input,label,line,statusNames,title } from './ui'
import { statuses } from '../reading/library'
import type { Row } from '../library/records'

const channels = new BroadcastChannel('library-revision')
const content = byId('items')
const notice = byId('notice')
const nav = byId('views')
const actions = byId('actions')
const heading = document.querySelector('h1')!
const routes = [
  ['recent',t('recent')],['marks',t('allHighlights')],
  ['queue',t('reviewQueue')],['docs',t('documents')],
  ['understood',t('understood')],['detached',t('detached')],
  ['archived',t('archive')],['current',t('currentDocument')],
] as const
type Route = typeof routes[number][0]
let state:Snapshot
let c:Catalog
let source:string|undefined
let route:Route = 'recent'
let filter:Filter = {}
let generation = 0
let saving = false
let loading = false
const selected = new Set<string>()
const chosenDocs = new Set<string>()
const chosenNotes = new Set<string>()
const countSelected = () => selected.size + chosenDocs.size + chosenNotes.size
const reset = () => {
  const hadSelection = countSelected() > 0
  selected.clear()
  chosenDocs.clear()
  chosenNotes.clear()
  return hadSelection
}
const query = input('search')
query.id = 'library-search'
query.oninput = () => { filter.query = query.value; changeFilters() }
byId('search').append(label(searchLabel,query))

function saveRows(revision:string,rows:Row[],checkDevice?:(store:IDBObjectStore) => void) {
  if (new TextEncoder().encode(serialize(rows)).length > limit) throw Error()
  return replace(revision,rows,undefined,false,checkDevice)
}

const captureCommit = (before = state):Commit => async (build,onError,checkDevice) => {
  if (saving) return false
  const modalBody = dialog.querySelector('.dialog-body')
  const buttons = dialog.open ? [...dialog.querySelectorAll('button:not(:disabled)')] : []
  saving = true
  dialog.setAttribute('aria-busy','true')
  buttons.forEach(b => { b.setAttribute('aria-disabled','true') })
  try {
    await saveRows(before.revision,build(before.rows),checkDevice)
    if (dialog.open && modalBody?.isConnected) dialog.close()
    channels.postMessage('changed')
    await load()
    return true
  } catch {
    if (onError) onError()
    else alert(t('checkForMissingValuesCycles'))
    return false
  } finally {
    saving = false
    dialog.removeAttribute('aria-busy')
    buttons.forEach(b => { b.removeAttribute('aria-disabled') })
  }
}

function manual() {
  const commit = captureCommit()
  const {body,open} = modal(t('newDocumentNote'))
  const name = input('text')
  name.maxLength = 512
  const note = el('textarea')
  note.maxLength = 131072
  note.rows = 6
  const save = button(t('saveLocally'),async () => {
    if (!note.value.trim()) return note.focus()
    const doc = meta()
    const identity = await digest('manual:'+doc.id)
    if (!save.isConnected || !dialog.open) return
    if (await commit(rows => [...rows,
      {...doc,type:'document',kind:'local',identity,title:name.value.trim() || undefined},
      {...meta(),type:'note',document:doc.id,text:note.value}])) {
      navigate('recent',undefined,false)
      byId('new-note').focus()
    }
  })
  body.append(label(t('optionalTitle'),name),
    label(t('pasteOrTypeTextHere'),note))
  open(line(save,button(t('cancel'),() => dialog.close())),note)
}

function navigate(key:Route, doc?:string, focus = true, learning?:string) {
  route = key
  filter = doc ? {document:doc} : {learning}
  query.value = ''
  updateView()
  results(reset() ? t('viewChangedSelectionCleared') : '')
  if (focus) heading.focus()
}

const start = byId('learn-start')
const guide = el('details')
const steps = el('ol')
for (const step of [t('guideAsk'),t('guideReview'),t('guideReturn')]) steps.append(el('li',step))
guide.append(el('summary',t('learningGuide')),steps,el('small',t('guideKeys',{keys:enterKeys})),
  button(t('allHighlights'),() => navigate('marks')))
const questions = button('',() => navigate('marks',undefined,true,'open'))
questions.id = 'open-questions'
start.append(guide,questions)

const picker = el('select')
const moreViews = t('moreViews')
const moreNav = el('details')
const extra = el('div')
extra.id = 'extra-views'
moreNav.append(el('summary',moreViews),extra)
nav.setAttribute('aria-label',t('view'))
const viewGroup = el('optgroup')
viewGroup.label = t('view')
const otherGroup = el('optgroup')
otherGroup.label = moreViews
picker.append(viewGroup,otherGroup)
for (const [index,[id,name]] of routes.entries()) {
  const b = button(name,() => navigate(id))
  b.id = 'nav-'+id
  const navGroup = index < 4 ? nav : extra
  const options = index < 4 ? viewGroup : otherGroup
  navGroup.append(b)
  options.append(new Option(name,id))
}
nav.append(moreNav)
picker.onchange = () => navigate(picker.value as Route)
byId('view-picker').append(label(t('view'),picker))
document.querySelector('#management summary')!.textContent = t('manageLibrary')
byId('manage').append(...tools(() => c,captureCommit),
  button(t('studySettings'),() => settings(c,captureCommit())),
  button(t('localRecovery'),() => chrome.tabs.create({url:'recovery.html'})))
const create = button(t('newDocumentNote'),manual)
create.id = 'new-note'
const preview = button(t('reviewExport'),() => {
  if (!loading) disclose(c,{ selected,docs:chosenDocs,notes:chosenNotes,results:resultIds,current:source })
})
preview.id = 'export'
function askLibrary(ids:string[]) {
  if (loading || !ids.length) return
  ask(c,state.revision,ids,undefined,() => {
    if (loading) return
    dialog.close()
    importAI.focus()
    importAI.click()
  })
}
const askMatches = button(t('askMatches'),() => {
  askLibrary(resultIds)
})
askMatches.id = 'ask-matches'
const importAI = button(t('importAiResponse'),() => {
  if (!loading) importResponse(c,captureCommit())
})
importAI.id = 'import-ai-response'
byId('tools').append(create,preview,askMatches,importAI)
let resultIds:string[] = []
const review = dailyReview(readLocal,async (revision,rows) => {
  await saveRows(revision,rows)
  channels.postMessage('changed')
  void load()
},() => heading.focus(),() => {
  moreNav.open = true
  navigate('detached')
})

function updateView() {
  heading.textContent = routes.find(([id]) => id === route)![1]
  picker.value = route
  for (const [id] of routes) {
    const control = byId('nav-'+id)
    if (id === route) control.setAttribute('aria-current','page')
    else control.removeAttribute('aria-current')
  }
}

function changeFilters() {
  results(reset() ? t('filtersChangedSelectionCleared') : '')
}

function clear() {
  filter = {}
  query.value = ''
  changeFilters()
}

let resultCount = 0
function counts(message = '') {
  const count = countSelected()
  notice.textContent = [message,t('resultCount',{count:resultCount}),
    t('selectedCount',{count})].filter(Boolean).join(uiLocale() === 'ja' ? ' · ' : ' ')
}
function askSelection(ids:Set<string>) {
  if (loading) return
  const matchingIds = new Set(resultIds)
  const marks = ids === chosenDocs
    ? c.entries.filter(e => ids.has(e.mark.document) && matchingIds.has(e.mark.id)).map(e => e.mark.id)
    : [...ids]
  if (marks.length) askLibrary(marks)
  else notice.textContent = t('noMatchingHighlightsChangeThe')
}
function bulkActions() {
  const docs = route === 'recent' || route === 'docs'
  const ids = docs ? chosenDocs : selected
  if (!ids.size) {
    actions.replaceChildren()
    actions.hidden = true
  } else if (actions.hidden) {
    actions.append(...bulk(c,docs,ids,captureCommit()))
    const askChecked = button(docs ? t('askCheckedDocuments') : t('askAi'),() => askSelection(ids))
    shortcut(askChecked)
    actions.append(askChecked)
    actions.hidden = !actions.childElementCount
  }
}

function check(set:Set<string>,id:string,name:string) {
  const box = input('checkbox')
  box.setAttribute('aria-label',name)
  box.checked = set.has(id)
  if (set === selected || set === chosenDocs) onEnter(box,() => {
    if (box.checked && !loading && box.isConnected) askSelection(set)
  })
  box.onchange = () => {
    if (box.checked) set.add(id)
    else set.delete(id)
    counts()
    bulkActions()
  }
  const target = label('',box)
  target.className = 'pick'
  return target
}
function results(message = '') {
  start.hidden = route !== 'recent'
  if (!start.hidden) {
    let count = 0
    for (const item of c.of('learning')) if (item.question) count++
    questions.hidden = !count
    questions.textContent = t('openQuestions',{count})
  }
  review.show(route === 'queue' ? c : undefined)
  showFilters(c,filter,changeFilters,clear)
  content.replaceChildren()
  actions.replaceChildren()
  actions.hidden = true
  const scope = {
    document: route === 'current' ? source ?? 'missing' : undefined,
    status: ['queue','understood','archived','detached'].includes(route) ? route : undefined,
  }
  const { results:marks,sources,documentNotes } = c.search(filter,scope)
  const docs = route === 'recent' || route === 'docs'
  resultIds = marks.map(e => e.mark.id)
  askMatches.hidden = !resultIds.length
  askMatches.textContent = t(filter.collections?.length ? 'askCollectionMatches' : 'askMatchesCount',{count:resultIds.length})
  const visible = [new Set(resultIds),new Set(sources.map(d => d.id)),new Set(documentNotes.map(n => n.id))]
  for (const [index,set] of [selected,chosenDocs,chosenNotes].entries())
    for (const id of set) if (!visible[index]!.has(id)) set.delete(id)
  resultCount = docs ? sources.length : marks.length + documentNotes.length
  counts(message)
  bulkActions()
  const commit = captureCommit()
  const cards: (() => HTMLElement)[] = []
  if (docs) {
    const byDocument = group(marks,e => e.mark.document)
    if (filter.oldest) sources.reverse()
    for (const d of sources) cards.push(() => {
      const card = el('article')
      card.className = 'document-card'
      const open = button(title(d),() => navigate('marks',d.id))
      card.append(line(check(chosenDocs,d.id,title(d)),open,el('small',d.link ? new URL(d.link).host : kinds[d.kind])))
      const assigned = new Set(c.memberships.get(d.id)?.map(m => m.collection))
      const collections = c.collections.filter(g => assigned.has(g.id)).map(g => g.name)
      if (collections.length) {
        const names = el('p',collections.join(' · '))
        names.className = 'document-card-collections'
        card.append(names)
      }
      const remove = (id:string) => confirm(t('permanentlyRemoveThisSavedData')) &&
        commit(rows => organize(rows,{op:'remove',id}))
      const docMarks = (byDocument.get(d.id) ?? []).map(e => e.mark.id)
      const controls = line()
      if (docMarks.length) controls.append(button(t('askDocumentMatches',{count:docMarks.length}),() => {
        askLibrary(docMarks)
      }))
      if (d.link || d.title) controls.append(button(t('forgetTitleUrl'),() =>
        commit(rows => organize(rows,{op:'unlink',id:d.id}))))
      for (const s of c.snapshots.get(d.id) ?? [])
        controls.append(button(t('deleteSnapshot'),() => remove(s.id)))
      if (controls.childElementCount) card.append(controls)
      for (const n of documentNotes.filter(n => n.document === d.id)) {
        const note = el('div')
        note.className = 'document-card-note'
        note.append(el('p',n.text),button(t('deleteNote'),() => remove(n.id)))
        card.append(note)
      }
      return card
    })
  } else {
    for (const { mark,source,segments,annotations,learning,tag,missing } of marks) cards.push(() => {
      const card = el('article')
      card.className = 'mark highlight-card'
      card.style.setProperty('--color',tag.color)
      const name = title(source)
      const jump = button(t('jumpToOpenPage'),async () => {
        if (!await chrome.runtime.sendMessage({op:'visit',id:mark.id}))
          notice.textContent = t('openTheOriginalPageAnd')
      })
      card.append(line(check(selected,mark.id,`${tag.name} · ${name} · ${segments[0]?.quote.slice(0,80) ?? ''}`),el('strong',tag.name),el('small',name),
        el('small',statusNames[statuses.indexOf(mark.status)]),el('small',new Date(mark.updated).toLocaleDateString())))
      if (missing) card.append(el('strong',t('detachedReconnectInThePanel')))
      for (const s of segments) card.append(el('blockquote',s.quote))
      for (const n of annotations) {
        const p = el('p',n.text)
        p.className = 'note'
        card.append(p)
      }
      const controls = line(jump,button(t('askAi'),() => askLibrary([mark.id])),
        learningButton(mark.id,state.revision,learning.length,counts))
      if (filter.learning === 'open') for (const item of learning) {
        if (!item.question) continue
        const text = el('p',item.question)
        text.id = 'pending-'+item.id
        const resume = learningButton(mark.id,state.revision,learning.length,counts,item.id)
        resume.setAttribute('aria-describedby',text.id)
        const pending = line(text,resume)
        pending.classList.add('pending')
        card.append(pending)
      }
      card.append(controls)
      return card
    })
    for (const n of documentNotes) cards.push(() => {
      const card = el('article')
      card.append(line(check(chosenNotes,n.id,t('includeNote')),
        el('strong',t('documentNote'))),el('p',n.text))
      return card
    })
  }
  if (!cards.length) {
    if (route === 'current' && !source) content.append(el('p',t('noSavedDocumentIsAssociated')))
    else if (!c.documents.length) content.append(el('h2',t('yourLibraryIsEmpty')),
      el('p',t('saveAHighlightOnA')))
    else if (byId('chips').childElementCount) content.append(
      el('p',t('noMatchesTryClearingA')),
      button(clearFilters,() => { clear(); query.focus() }))
    else content.append(el('p',t('noSavedItemsInThis')))
  }
  let offset = 0
  function more() {
    for (const build of cards.slice(offset,offset+50)) content.append(build())
    offset += 50
    if (cards.length > offset) {
      const b = button(t('showMore'),() => { b.remove(); more() })
      content.append(b)
    }
  }
  more()
}

async function readLocal() {
  const [snapshot,session] = await Promise.all([read(),chrome.runtime.sendMessage({op:'state'})])
  if (!session || !Array.isArray(session.missing)) throw Error()
  return { snapshot,missing:new Set<string>(session.missing),origin:session.origin as string|undefined }
}

async function load() {
  const serial = ++generation
  loading = true
  preview.setAttribute('aria-disabled','true')
  if (dialog.open && dialog.classList.contains('export')) dialog.close()
  if (!state) {
    start.hidden = true
    setAvailable(false)
    content.replaceChildren()
    notice.textContent = t('loadingLibrary')
  }
  try {
    const {snapshot,missing,origin} = await readLocal()
    if (serial !== generation) return
    state = snapshot
    c = catalog(state.rows,missing)
    source = c.documents.find(d => d.identity === origin)?.id
    setAvailable(true)
    results()
  } catch {
    if (serial !== generation) return
    start.hidden = true
    setAvailable(false)
    review.show()
    notice.textContent = t('couldntLoadTheLibrary')
    const retry = button(t('retry'),load)
    content.replaceChildren(retry)
  } finally {
    if (serial === generation) {
      loading = false
      preview.removeAttribute('aria-disabled')
    }
  }
}
function setAvailable(available:boolean) {
  for (const id of ['views','view-picker','management','tools','search','filter-panel','chips']) byId(id).inert = !available
  for (const id of ['tools','search','filter-panel','chips']) byId(id).hidden = !available
  if (!available) actions.hidden = true
}
byId('warning').textContent = t('libraryStaysInProfile')
document.title = t('library') + ' · Yomiiro'
updateView()
channels.onmessage = load
// Consume this fixed route once. Chrome still reports the original sender
// URL to the broker, which allows only these two exact library addresses.
const importing = location.hash === '#import'
if (importing) history.replaceState(null,'',location.pathname)
void load().then(() => {
  if (importing && state && !loading) importAI.click()
})
