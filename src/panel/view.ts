import { tagEditor } from './tags'
import type { Action, View } from '../reading/protocol'
import { tags } from '../reading/library'
import { cards } from './cards'
import { button, el, row, t } from './ui'

const content = document.getElementById('content')!
const feedback = document.getElementById('feedback')!
const report = (text:string) => { feedback.textContent = text }
document.getElementById('warning')!.textContent = t('Preview · Synthetic data only','開発版 · テストデータ専用')
let current: View | undefined
let child: string | undefined
let serial = 0
let busy = false
const send = async (action?: Action, version?: string) => chrome.runtime.sendMessage({
  op:'panel', child, windowId:(await chrome.windows.getCurrent()).id, action, version,
})
function clear() {
  ++serial
  // A restored grant must never resume the previous frame selection.
  child = undefined
  current = undefined
  content.replaceChildren()
  report(t('Check website or local HTML access in the toolbar. Reload after switching chats. For restricted pages, use New document note in the library.',
    'ツールバーでサイトやローカル HTML の許可を確認し、チャットを切り替えたら再読み込みしてください。制限されたページではライブラリの「新しい文書メモ」をご利用ください。'))
}
async function save(action: Action) {
  if (!current || busy) return
  const version = current.version
  busy = true
  content.inert = true
  try {
    let result = await send(action,version)
    if (result?.displaced && action.op === 'capture') {
      if (!confirm(result.displaced + t(' annotated passages will be replaced. Move their notes to the document?',
        ' 件のメモ付き項目を置き換え、メモを文書に移しますか？'))) return
      result = await send({ ...action, confirmation:result.confirmation },version)
    }
    if (result !== true) throw Error()
    report(action.op === 'jump' ? '' : t('Updated locally','更新しました'))
    await load()
  } catch {
    await load()
    report(t('Could not update. Check access, selection or library size.',
      '更新できません。権限、選択、容量を確認してください。'))
  } finally { busy = false; content.inert = false }
}
function render(view:View) {
  const buttons = row()
  for (const tag of tags(view.rows).filter(t => !t.archived)) {
    const count = view.rows.filter(r => r.type === 'highlight' && r.tag === tag.id).length
    buttons.append(button((tag.shortcut ? tag.shortcut + ' · ' : '') + tag.name + ' (' + count + ')',
      () => save({ op:'capture',tag:tag.id }),tag.color))
  }
  const undo = button(t('Undo','元に戻す'), () => save({ op:'undo' }))
  undo.disabled = !view.undo
  content.replaceChildren(el('h1',view.site || t('Local HTML','ローカル HTML')),el('small',t('Select text on the page, then choose a tag.',
    'ページで文章を選択し、タグを選んでください。')),buttons,
    row(undo,button(t('Hide','隠す'), () => save({ op:'hide',value:true })),
      button(t('Show','表示'), () => save({ op:'hide',value:false }))),
    tagEditor(view,save),
    row(...(view.site && !view.embedded ? [button(t('Save title & link','タイトルとリンクを保存'), () => confirm(t(
      'Save this title and URL locally? Paths may contain private information. Credentials, queries and fragments are omitted.',
      'タイトルとリンクを保存しますか？パスに個人情報が含まれる場合があります。認証情報、クエリ、フラグメントは除外します。')) && save({ op:'source' }))] : []),
      button(t('Save snapshot','本文を保存'), () => confirm(t(
        'Replace any saved snapshot with visible text from this page? This may include unrelated text and miss unloaded content.',
        'このページの表示テキストで保存済みの本文を置き換えますか？無関係な内容が入り、未読込部分は含まれません。')) && save({ op:'snapshot' }))),
    button(view.embedded ? t('Return to page','親ページに戻る') : t('Read a permitted embedded frame','許可済みの埋め込みを読む'),() => {
      child = view.embedded ? undefined : 'open'
      current = undefined
      void load()
    }), cards(view,save,report))
}
async function load() {
  const request = ++serial
  try {
    const view: View = await send()
    if (serial !== request) return
    if (!view?.version && child) {
      child = undefined
      await load()
      report(t('Allow both sites separately. Only one visible HTTPS frame is supported.',
        '両方のサイトを個別に許可してください。表示中の HTTPS フレームが1つの場合のみ対応します。'))
      return
    }
    if (!view?.version) return clear()
    child = view.embedded
    if (view.version === current?.version) return
    if (!current) report('')
    current = view
    render(view)
  } catch { if (request === serial) clear() }
}
const changes = new BroadcastChannel('reading-view')
changes.onmessage = e => {
  if (e.data === 'clear') clear()
  void load()
}
chrome.tabs.onActivated.addListener(() => { clear(); void load() })
document.addEventListener('visibilitychange', () => { clear(); if (!document.hidden) void load() })
void load()
