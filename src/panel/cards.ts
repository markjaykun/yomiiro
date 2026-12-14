import type { Of } from '../reading/edit'
import { statuses, tags } from '../reading/library'
import type { View } from '../reading/protocol'
import { button, el, row, select, t, type Save } from './ui'

const names = [t('Unreviewed','未確認'),t('Reviewing','復習中'),t('Understood','理解済み'),t('Archived','保管済み')]
const states = statuses.map((id,i) => [id,names[i]!])
const deletion = t('Delete permanently? This cannot be undone.','完全に削除しますか？元に戻せません。')

export function cards(view: View, save: Save, report: (s:string) => void) {
  const box = el('div')
  const palette = tags(view.rows).filter(r => !r.archived)
  const marks = view.rows.filter((r): r is Of<'highlight'> => r.type === 'highlight')
  const segments = view.rows.filter((r): r is Of<'segment'> => r.type === 'segment')
  const parts = (id:string) => segments.filter(s => s.highlight === id).sort((a,b) => a.ordinal-b.ordinal)
  const position = (id:string) => view.live[parts(id)[0]!.id] ?? Infinity
  marks.sort((a,b) => position(a.id) - position(b.id))
  const notes = view.rows.filter((r): r is Of<'note'> => r.type === 'note')
  function editor(highlight?: string, old?: Of<'note'>) {
    const field = el('textarea')
    field.rows = 2
    field.value = old?.text ?? ''
    field.placeholder = highlight ? t('Private passage note','この箇所のメモ') : t('Private document note','文書のメモ')
    field.setAttribute('aria-label',field.placeholder)
    const controls = row(button(old ? t('Save note','メモを保存') : t('Add note','メモを追加'), () =>
      field.value.trim() && save({ op:'note',id:old?.id,highlight,text:field.value })))
    if (old) controls.append(button(t('Delete note','メモを削除'), () =>
      confirm(deletion) && save({ op:'delete',id:old.id })))
    const block = el('div')
    block.append(field,controls)
    return block
  }
  const selected = new Set<string>()
  const bulk = select(t('Bulk status','一括変更'),states)
  const apply = button(t('Apply to selected','選択した項目に適用'), () => selected.size &&
    save({ op:'status',ids:[...selected],status:bulk.value as Of<'highlight'>['status'] }))
  const jump = (id:string) => save({ op:'jump',id })
  const attached = marks.filter(m => Number.isFinite(position(m.id)))
  let cursor = -1
  function move(direction:number) {
    if (!attached.length) return
    cursor = (cursor < 0 && direction < 0 ? attached.length-1 : (cursor+direction+attached.length)%attached.length)
    const id = attached[cursor]!.id
    document.getElementById(id)?.scrollIntoView({ block:'nearest' })
    jump(id)
  }
  box.append(el('h2',t('Passages','ハイライト') + ' · ' + marks.length),
    el('small',statuses.map((s,i) => names[i] + ' ' + marks.filter(m => m.status === s).length).join(' · ')))
  if (marks.length) box.append(row(button(t('← Previous','← 前へ'), () => move(-1)),
    button(t('Next →','次へ →'), () => move(1))), row(bulk,apply))
  for (const m of marks) {
    const card = el('article')
    card.id = m.id
    const tag = tags(view.rows).find(tag => tag.id === m.tag)!
    card.style.setProperty('--tag',tag.color)
    const check = el('input')
    check.type = 'checkbox'
    check.setAttribute('aria-label',t('Select passage','項目を選択'))
    check.onchange = () => check.checked ? selected.add(m.id) : selected.delete(m.id)
    const status = select(t('Review status','学習状態'),states,m.status)
    status.onchange = () => save({ op:'status',ids:[m.id],status:status.value as typeof m.status })
    const choices = select(t('Change tag','タグ変更'),[...palette,...tag.archived ? [tag] : []].map(t => [t.id,t.name]),m.tag)
    choices.onchange = () => save({ op:'retag',id:m.id,tag:choices.value })
    const spans = parts(m.id)
    const quote = spans.map(p => p.quote).join(' … ')
    const actions = row()
    if (spans.some(p => view.live[p.id] === undefined)) {
      const warning = el('small',t(
        'Detached · The saved position could not be verified. Select the intended text and choose Reconnect.',
        '未接続 · 保存した位置を確認できません。対象の文章を選択して「再接続」を押してください。'))
      warning.className = 'missing'
      card.append(warning)
      actions.append(button(t('Reconnect','再接続'), () =>
        confirm(t('Replace all ranges with the current selection?','すべての範囲を現在の選択で置き換えますか？')) &&
        save({ op:'capture',tag:m.tag,reconnect:m.id })))
    } else actions.append(button(t('Jump','移動'), () => jump(m.id)))
    actions.append(button(t('Copy quote','引用をコピー'), async () => {
      if (!confirm(t('Clipboard history may keep this text. Copy?','履歴に残る場合があります。コピーしますか？') + '\n\n' + quote)) return
      try { await navigator.clipboard.writeText(quote); report(t('Copied','コピーしました')) }
      catch { report(t('Clipboard unavailable','コピーできませんでした')) }
    }),button(t('Delete','削除'), () => confirm(deletion) && save({ op:'delete',id:m.id })))
    card.append(row(check,choices,status),el('blockquote',quote),actions)
    for (const n of notes.filter(n => n.highlight === m.id)) card.append(editor(m.id,n))
    card.append(editor(m.id))
    box.append(card)
  }
  box.append(el('h2',t('Document notes','文書のメモ')))
  for (const n of notes.filter(n => !n.highlight)) box.append(editor(undefined,n))
  box.append(editor())
  return box
}
