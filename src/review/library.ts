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
import { byId,button,dialog,dropdown,el,input,label,line,states,statusNames,t,title } from './ui'
import { statuses } from '../reading/library'

const channels = new BroadcastChannel('library-revision')
const content = byId('items')
const notice = byId('notice')
const nav = document.querySelector('nav')!
const filters = byId('filters')
const actions = byId('actions')
const heading = document.querySelector('h1')!
const routes = [
  ['recent',t('Recent documents','最近の文書')],['marks',t('All highlights','全ハイライト')],
  ['docs',t('Documents','文書')],['queue',t('Review queue','復習待ち')],
  ['understood',t('Understood','理解済み')],['detached',t('Detached','未接続')],
  ['archived',t('Archive','保管済み')],['current',t('Current document','現在の文書')],
] as const
let state:Snapshot
let c:Catalog
let source:string|undefined
let route = 'recent'
let filter:Filter = {}
let generation = 0
const selected = new Set<string>()
const chosenDocs = new Set<string>()
const chosenNotes = new Set<string>()
const reset = () => { selected.clear(); chosenDocs.clear(); chosenNotes.clear() }
const all = ['',t('All','すべて')]
const refresh = () => { reset(); results() }

const commit:Commit = async build => {
  try {
    const rows = build(state.rows)
    if (new TextEncoder().encode(serialize(rows)).length > limit) throw Error()
    await replace(state.revision,rows)
    channels.postMessage('changed')
    await load()
  } catch {
    alert(t('Check for missing values, cycles, storage limits or stale data. Reload to retry.',
      '入力、循環参照、容量、変更の競合を確認し、再読み込みしてください。'))
  }
}

function manual() {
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
    route = 'recent'
    await commit(rows => [...rows,
      {...doc,type:'document',kind:'local',identity,title:name.value.trim() || undefined},
      {...meta(),type:'note',document:doc.id,text:note.value}])
    if (!dialog.open) document.getElementById('new-note')?.focus()
  })
  body.append(label(t('Optional title','タイトル（任意）'),name),
    label(t('Paste or type text here','テキストを貼り付けるか入力してください'),note))
  open(line(save,button(t('Cancel','キャンセル'),() => dialog.close())),note)
}

function navigate(key:string, doc?:string) {
  route = key
  filter = { document: doc ?? (key === 'current' ? source ?? 'missing' : undefined),
    status: ['queue','understood','archived','detached'].includes(key) ? key : undefined }
  heading.textContent = routes.find(([id]) => id === key)![1]
  nav.replaceChildren()
  for (const [id,name] of routes) {
    const b = button(name,() => navigate(id))
    b.id = 'nav-'+id
    if (id === route) b.setAttribute('aria-current','page')
    nav.append(b)
  }
  nav.append(...tools(c,commit),button(t('Study settings','学習設定'),() => settings(c,commit)))
  const create = button(t('New document note','新しい文書メモ'),manual)
  create.id = 'new-note'
  nav.append(create)
  nav.append(button(t('Local recovery','ローカル復元'),() => chrome.tabs.create({url:'recovery.html'})))
  filters.replaceChildren()
  const q = input('search')
  q.placeholder = t('Passages, notes or titles','本文、メモ、タイトル')
  q.oninput = () => { filter.query = q.value; refresh() }
  filters.append(label(t('Search','検索'),q))
  function facet(field:'site'|'tag'|'status'|'document',caption:string,options:string[][]) {
    const select = dropdown(filters,caption,[all,...options],filter[field])
    select.onchange = () => { filter[field] = select.value; refresh() }
  }
  facet('tag',t('Tag','タグ'),[...c.tags.values()].map(r => [r.id,r.name]))
  facet('status',t('Status','状態'),[...states,['queue',routes[3][1]],['detached',routes[5][1]]])
  const sites = new Set(c.documents.flatMap(d => d.link ? [new URL(d.link).host] : []))
  facet('site',t('Saved site','保存サイト'),[...sites].map(site => [site,site]))
  facet('document',t('Document','文書'),c.documents.map(d => [d.id,title(d)]))
  const groups = dropdown(filters,t('Collections','コレクション'),c.collections.map(g => [g.id,g.name]))
  groups.multiple = true
  groups.size = 2
  groups.selectedIndex = -1
  groups.onchange = () => { filter.collections = [...groups.selectedOptions].map(o => o.value); refresh() }
  for (const field of ['from','until'] as const) {
    const date = input('date')
    date.onchange = () => {
      const local = new Date(date.value+'T00:00:00')
      if (field === 'until') local.setDate(local.getDate()+1)
      filter[field] = date.value ? local.getTime() : undefined
      refresh()
    }
    filters.append(label(field === 'from' ? t('From','開始日') : t('Through','終了日'),date))
  }
  const order = dropdown(filters,t('Activity','更新順'),[['',t('Newest','新しい順')],['old',t('Oldest','古い順')]])
  order.onchange = () => { filter.oldest = !!order.value; refresh() }
  refresh()
}

function check(set:Set<string>,id:string,name:string) {
  const box = input('checkbox')
  box.setAttribute('aria-label',name)
  box.checked = set.has(id)
  box.onchange = () => { if (box.checked) set.add(id); else set.delete(id) }
  return box
}
function results() {
  content.replaceChildren()
  actions.replaceChildren()
  const { results:marks,sources,documentNotes } = c.search(filter)
  const docs = route === 'recent' || route === 'docs'
  notice.textContent = (docs ? sources.length : marks.length) + t(' results',' 件') +
    (route === 'current' && !source ? t(' · Open from a saved page',' · 保存ページから開いてください') : '')
  const preview = button(t('Review export','出力を確認'),() => disclose(c,{
    selected,docs:chosenDocs,notes:chosenNotes,results:marks.map(e => e.mark.id),current:source,
  }))
  preview.className = 'primary'
  preview.id = 'export'
  byId('tools').replaceChildren(preview)
  actions.append(...bulk(c,docs,docs ? chosenDocs : selected,commit))
  const cards: (() => HTMLElement)[] = []
  if (docs) {
    if (filter.oldest) sources.reverse()
    for (const d of sources) cards.push(() => {
      const card = el('article')
      const open = button(title(d),() => navigate('marks',d.id))
      card.append(line(check(chosenDocs,d.id,title(d)),open,el('small',d.link ? new URL(d.link).host : d.kind)))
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
      card.append(line(check(selected,mark.id,name),el('strong',tag.name),el('small',name),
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

async function load() {
  const serial = ++generation
  dialog.close()
  content.replaceChildren()
  actions.replaceChildren()
  filters.replaceChildren()
  nav.replaceChildren()
  byId('tools').replaceChildren()
  try {
    const [snapshot,session] = await Promise.all([read(),chrome.runtime.sendMessage({op:'state'})])
    if (serial !== generation) return
    state = snapshot
    c = catalog(state.rows,new Set(session?.missing))
    source = c.documents.find(d => d.identity === session?.origin)?.id
    navigate(route)
  } catch { notice.textContent = t('Library unavailable. Reload to retry.','ライブラリを再読み込みしてください。') }
}
byId('warning').textContent = t('Private preview · Use only synthetic data.','開発版 · テストデータ専用')
document.title = t('Library','ライブラリ') + ' · Yomiiro'
channels.onmessage = load
void load()
