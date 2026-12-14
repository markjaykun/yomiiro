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
import { catalog, type Catalog, type Filter } from './catalog'
import { clearFilters,kinds,searchLabel,showFilters } from './filters'
import { dailyReview } from './daily-ui'
import { byId,button,dialog,el,input,label,line,statusNames,t,title } from './ui'
import { statuses } from '../reading/library'
import type { Row } from '../library/records'

const channels = new BroadcastChannel('library-revision')
const content = byId('items')
const notice = byId('notice')
const nav = byId('views')
const actions = byId('actions')
const heading = document.querySelector('h1')!
const routes = [
  ['recent',t('Recent','最近の文書')],['marks',t('All highlights','全ハイライト')],
  ['queue',t('Review queue','復習待ち')],['docs',t('Documents','文書')],
  ['understood',t('Understood','理解済み')],['detached',t('Detached','未接続')],
  ['archived',t('Archive','保管済み')],['current',t('Current document','現在の文書')],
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

function saveRows(revision:string,rows:Row[]) {
  if (new TextEncoder().encode(serialize(rows)).length > limit) throw Error()
  return replace(revision,rows)
}

const captureCommit = (before = state):Commit => async (build,onError) => {
  if (saving) return false
  const modalBody = dialog.querySelector('.dialog-body')
  const buttons = dialog.open ? [...dialog.querySelectorAll('button:not(:disabled)')] : []
  saving = true
  dialog.setAttribute('aria-busy','true')
  buttons.forEach(b => { b.setAttribute('aria-disabled','true') })
  try {
    await saveRows(before.revision,build(before.rows))
    if (dialog.open && modalBody?.isConnected) dialog.close()
    channels.postMessage('changed')
    await load()
    return true
  } catch {
    if (onError) onError()
    else alert(t('Check for missing values, cycles, storage limits or stale data. Reload to retry.',
      '入力、循環参照、容量、変更の競合を確認し、再読み込みしてください。'))
    return false
  } finally {
    saving = false
    dialog.removeAttribute('aria-busy')
    buttons.forEach(b => { b.removeAttribute('aria-disabled') })
  }
}

function manual() {
  const commit = captureCommit()
  const {body,open} = modal(t('New document note','新しい文書メモ'))
  const name = input('text')
  name.maxLength = 512
  const note = el('textarea')
  note.maxLength = 131072
  note.rows = 6
  const save = button(t('Save locally','ローカルに保存'),async () => {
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
  body.append(label(t('Optional title','タイトル（任意）'),name),
    label(t('Paste or type text here','テキストを貼り付けるか入力してください'),note))
  open(line(save,button(t('Cancel','キャンセル'),() => dialog.close())),note)
}

function navigate(key:Route, doc?:string, focus = true) {
  route = key
  filter = doc ? {document:doc} : {}
  query.value = ''
  updateView()
  results(reset() ? t('View changed; selection cleared.','表示を変更し、項目の選択を解除しました。') : '')
  if (focus) heading.focus()
}

const picker = el('select')
const moreViews = t('More views','その他の表示')
const moreNav = el('details')
const extra = el('div')
extra.id = 'extra-views'
moreNav.append(el('summary',moreViews),extra)
nav.setAttribute('aria-label',t('View','表示'))
const viewGroup = el('optgroup')
viewGroup.label = t('View','表示')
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
byId('view-picker').append(label(t('View','表示'),picker))
document.querySelector('#management summary')!.textContent = t('Manage library','ライブラリの管理')
byId('manage').append(...tools(() => c,captureCommit),
  button(t('Study settings','学習設定'),() => settings(c,captureCommit())),
  button(t('Local recovery','ローカル復元'),() => chrome.tabs.create({url:'recovery.html'})))
const create = button(t('New document note','新しい文書メモ'),manual)
create.id = 'new-note'
const preview = button(t('Review export','出力を確認'),() => {
  if (!loading) disclose(c,{ selected,docs:chosenDocs,notes:chosenNotes,results:resultIds,current:source })
})
preview.id = 'export'
byId('tools').append(create,preview)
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
  results(reset() ? t('Filters changed; selection cleared.','絞り込みを変更し、項目の選択を解除しました。') : '')
}

function clear() {
  filter = {}
  query.value = ''
  changeFilters()
}

let resultCount = 0
function counts(message = '') {
  const count = countSelected()
  notice.textContent = [message,t(`${resultCount} results`,`${resultCount} 件`),
    t(`${count} selected`,`${count} 件を選択中`)].filter(Boolean).join(' · ')
}
function bulkActions() {
  const docs = route === 'recent' || route === 'docs'
  const ids = docs ? chosenDocs : selected
  if (!ids.size) {
    actions.replaceChildren()
    actions.hidden = true
  } else if (actions.hidden) {
    actions.append(...bulk(c,docs,ids,captureCommit()))
    actions.hidden = !actions.childElementCount
  }
}

function check(set:Set<string>,id:string,name:string) {
  const box = input('checkbox')
  box.setAttribute('aria-label',name)
  box.checked = set.has(id)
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
  const visible = [new Set(resultIds),new Set(sources.map(d => d.id)),new Set(documentNotes.map(n => n.id))]
  for (const [index,set] of [selected,chosenDocs,chosenNotes].entries())
    for (const id of set) if (!visible[index]!.has(id)) set.delete(id)
  resultCount = docs ? sources.length : marks.length + documentNotes.length
  counts(message)
  bulkActions()
  const commit = captureCommit()
  const cards: (() => HTMLElement)[] = []
  if (docs) {
    if (filter.oldest) sources.reverse()
    for (const d of sources) cards.push(() => {
      const card = el('article')
      const open = button(title(d),() => navigate('marks',d.id))
      card.append(line(check(chosenDocs,d.id,title(d)),open,el('small',d.link ? new URL(d.link).host : kinds[d.kind])))
      const assigned = new Set(c.memberships.get(d.id)?.map(m => m.collection))
      card.append(el('p',c.collections.filter(g => assigned.has(g.id)).map(g => g.name).join(' · ')))
      const remove = (id:string) => confirm(t('Permanently remove this saved data?','保存内容を削除しますか？')) &&
        commit(rows => organize(rows,{op:'remove',id}))
      if (d.link || d.title) card.append(button(t('Forget title & URL','タイトルとリンクを削除'),() =>
        commit(rows => organize(rows,{op:'unlink',id:d.id}))))
      for (const s of c.snapshots.get(d.id) ?? [])
        card.append(button(t('Delete snapshot','本文を削除'),() => remove(s.id)))
      for (const n of documentNotes.filter(n => n.document === d.id))
        card.append(el('p',n.text),button(t('Delete note','メモを削除'),() => remove(n.id)))
      return card
    })
  } else {
    for (const { mark,source,segments,annotations,tag,missing } of marks) cards.push(() => {
      const card = el('article')
      card.className = 'mark'
      card.style.setProperty('--color',tag.color)
      const name = title(source)
      const jump = button(t('Jump to open page','開いているページに移動'),async () => {
        if (!await chrome.runtime.sendMessage({op:'visit',id:mark.id}))
          notice.textContent = t('Open the original page and grant access first.','元のページを開いてアクセスを許可してください。')
      })
      card.append(line(check(selected,mark.id,`${tag.name} · ${name} · ${segments[0]?.quote.slice(0,80) ?? ''}`),el('strong',tag.name),el('small',name),
        el('small',statusNames[statuses.indexOf(mark.status)]),el('small',new Date(mark.updated).toLocaleDateString())))
      if (missing) card.append(el('strong',t('Detached · Reconnect in the panel','未接続 · パネルで再接続')))
      for (const s of segments) card.append(el('blockquote',s.quote))
      for (const n of annotations) {
        const p = el('p',n.text)
        p.className = 'note'
        card.append(p)
      }
      card.append(jump)
      return card
    })
    for (const n of documentNotes) cards.push(() => {
      const card = el('article')
      card.append(line(check(chosenNotes,n.id,t('Include note','メモを含める')),
        el('strong',t('Document note','文書メモ'))),el('p',n.text))
      return card
    })
  }
  if (!cards.length) {
    if (route === 'current' && !source) content.append(el('p',t('No saved document is associated with this tab.',
      'このタブに対応する保存済み文書がありません。')))
    else if (!c.documents.length) content.append(el('h2',t('Your library is empty','ライブラリに保存された項目はありません')),
      el('p',t('Save a highlight on a supported page, or add a document note.',
        '対応ページでハイライトを保存するか、文書メモを追加してください。')))
    else if (byId('chips').childElementCount) content.append(
      el('p',t('No matches. Try clearing a filter.','一致する項目がありません。絞り込み条件を解除してみてください。')),
      button(clearFilters,() => { clear(); query.focus() }))
    else content.append(el('p',t('No saved items in this view.','この表示に保存された項目はありません。')))
  }
  let offset = 0
  function more() {
    for (const build of cards.slice(offset,offset+50)) content.append(build())
    offset += 50
    if (cards.length > offset) {
      const b = button(t('Show more','さらに表示'),() => { b.remove(); more() })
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
    setAvailable(false)
    content.replaceChildren()
    notice.textContent = t('Loading library…','ライブラリを読み込み中…')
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
    setAvailable(false)
    review.show()
    notice.textContent = t('Couldn’t load the library.','ライブラリを読み込めませんでした。')
    const retry = button(t('Retry','再試行'),load)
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
byId('warning').textContent = t('Private preview · Use only synthetic data.','開発版 · テストデータ専用')
document.title = t('Library','ライブラリ') + ' · Yomiiro'
updateView()
channels.onmessage = load
void load()
