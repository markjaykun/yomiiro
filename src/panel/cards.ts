import { statuses, tags } from '../reading/library'
import type { Of } from '../reading/edit'
import type { View } from '../reading/protocol'
import { button, el, group, label, row, select, t, type Save } from './ui'

const names = [t('Unreviewed','未確認'),t('Reviewing','復習中'),t('Understood','理解済み'),t('Archived','保管済み')]
const states = statuses.map((id,i) => [id,names[i]!])
const deletion = t('Delete permanently? This cannot be undone.','完全に削除しますか？元に戻せません。')
export type CardState = { note?: { key:string, text:string }, selected:Set<string> }
export const cardState = ():CardState => ({ selected:new Set() })

function passages(view:View) {
  const byMark = new Map<string,Of<'segment'>[]>()
  for (const row of view.rows) if (row.type === 'segment') {
    const list = byMark.get(row.highlight) ?? []
    list.push(row)
    byMark.set(row.highlight,list)
  }
  return view.rows.flatMap(row => {
    if (row.type !== 'highlight') return []
    const parts = (byMark.get(row.id) ?? []).sort((a,b) => a.ordinal-b.ordinal)
    const attached = !!parts.length && parts.every(p => view.live[p.id] !== undefined)
    return [{ mark:row, parts, attached, position:view.live[parts[0]?.id ?? ''] ?? Infinity }]
  })
}

export function recentAttached(view:View) {
  return passages(view).filter(p => p.attached).sort((a,b) =>
    b.mark.updated-a.mark.updated || a.mark.id.localeCompare(b.mark.id))[0]?.mark.id
}

export function cards(view:View, save:Save, report:(s:string) => void, state = cardState()) {
  const box = el('div')
  box.className = 'card-sections'
  const palette = tags(view.rows)
  const active = palette.filter(r => !r.archived)
  const items = passages(view).sort((a,b) => a.position-b.position)
  const notes = view.rows.filter((r):r is Of<'note'> => r.type === 'note')
  for (const id of state.selected) if (!items.some(p => p.mark.id === id)) state.selected.delete(id)
  let refreshEditors = () => {}
  const triggers:HTMLButtonElement[] = []
  function editor(highlight?:string, old?:Of<'note'>) {
    const key = old?.id ?? highlight ?? 'document'
    const block = el('div')
    const caption = old ? t('Edit note','メモを編集') : t('Add a note','メモを追加')
    const trigger = button(caption,() => {
      if (state.note) return
      state.note = { key,text:old?.text ?? '' }
      refreshEditors()
      draw(true)
    })
    trigger.id = 'note-' + key
    triggers.push(trigger)
    function draw(focus = false) {
      block.replaceChildren()
      if (state.note?.key !== key) {
        if (old) {
          const text = el('p',old.text)
          text.className = 'passage-note'
          block.append(text)
        }
        block.append(trigger)
        return
      }
      const draft = state.note
      const field = el('textarea')
      field.id = 'draft-' + key
      field.rows = 3
      field.maxLength = 131072
      field.value = draft.text
      field.oninput = () => { draft.text = field.value; field.removeAttribute('aria-invalid'); error.textContent = '' }
      const error = el('small')
      error.id = 'note-error-' + key
      field.setAttribute('aria-describedby',error.id)
      const controls = row()
      const submit = button(t('Save note','メモを保存'),() => {
        if (!draft.text.trim()) {
          field.setAttribute('aria-invalid','true')
          error.textContent = t('Enter a note.','メモを入力してください。')
          field.focus()
          return
        }
        return save({ op:'note',id:old?.id,highlight,text:draft.text })
      })
      submit.className = 'primary'
      submit.id = 'save-note-' + key
      const cancel = button(t('Cancel','キャンセル'),() => {
        state.note = undefined
        draw()
        refreshEditors()
        trigger.focus()
      })
      cancel.id = 'cancel-note-' + key
      controls.append(submit,cancel)
      if (old) {
        const remove = button(t('Delete note','メモを削除'),() => confirm(deletion) && save({ op:'delete',id:old.id }))
        remove.className = 'danger'
        remove.id = 'remove-note-' + key
        controls.append(remove)
      }
      block.append(label(highlight ? t('Private passage note','この箇所のメモ') :
        t('Private document note','文書のメモ'),field),error,controls)
      if (focus) field.focus()
    }
    draw()
    return block
  }
  refreshEditors = () => {
    for (const trigger of triggers) trigger.setAttribute('aria-disabled',String(!!state.note))
  }
  const section = el('section')
  const title = el('h2',t(`Passages (${items.length})`,`ハイライト（${items.length} 件）`))
  title.id = 'passages'
  title.tabIndex = -1
  section.append(title)
  if (!items.length) section.append(el('p',t('No highlights on this page yet.','このページにはまだハイライトがありません。')))
  const stats = statuses.map((s,i) => names[i] + ' ' + items.filter(p => p.mark.status === s).length)
  if (items.length) section.append(el('small',stats.join(' · ')))
  const bulk = select(t('Bulk status','一括変更'),states)
  const apply = button(t('Apply to selected','選択した項目に適用'),() => state.selected.size &&
    save({ op:'status',ids:[...state.selected],status:bulk.value as Of<'highlight'>['status'] }))
  const count = el('small')
  count.setAttribute('role','status')
  const bar = row(count,label(t('Bulk status','一括変更'),bulk),apply)
  function selection() {
    bar.hidden = !state.selected.size
    count.textContent = t(`${state.selected.size} selected`,`${state.selected.size} 件を選択中`)
  }
  section.append(bar)
  selection()
  const attached = items.filter(item => item.attached)
  let cursor = -1
  function move(direction:number) {
    cursor = (cursor < 0 && direction < 0 ? attached.length-1 : (cursor+direction+attached.length)%attached.length)
    const id = attached[cursor]!.mark.id
    document.getElementById(id)?.scrollIntoView({ block:'nearest' })
    return save({ op:'jump',id })
  }
  if (attached.length) section.append(row(button(t('← Previous','← 前へ'),() => move(-1)),
    button(t('Next →','次へ →'),() => move(1))))
  for (const {mark:m,parts,attached} of items) {
    const card = el('article')
    card.id = m.id
    const tag = palette.find(tag => tag.id === m.tag)!
    card.style.setProperty('--tag',tag.color)
    const tagName = el('strong',tag.name)
    tagName.id = 'tag-' + m.id
    const quote = el('blockquote',parts.map(p => p.quote).join(' … '))
    quote.id = 'quote-' + m.id
    card.setAttribute('aria-labelledby',tagName.id + ' ' + quote.id)
    const check = el('input')
    check.id = 'select-' + m.id
    check.type = 'checkbox'
    check.checked = state.selected.has(m.id)
    check.onchange = () => { if (check.checked) state.selected.add(m.id); else state.selected.delete(m.id); selection() }
    const status = select(t('Review status','学習状態'),states,m.status)
    status.id = 'status-' + m.id
    status.onchange = () => save({ op:'status',ids:[m.id],status:status.value as typeof m.status })
    card.append(row(tagName,el('small',names[statuses.indexOf(m.status)]),label(t('Select passage','項目を選択'),check)),quote)
    if (!attached) {
      const warning = el('small',t('Detached · Select the original passage, then reconnect.',
        '未接続 · 元の文章を選択してから再接続してください。'))
      warning.className = 'missing'
      card.append(warning)
    }
    const jump = attached ? button(t('Jump','移動'),() => save({ op:'jump',id:m.id })) :
      button(t('Reconnect','再接続'),() => confirm(t('Replace all ranges with the current selection?',
        'すべての範囲を現在の選択で置き換えますか？')) && save({ op:'capture',tag:m.tag,reconnect:m.id }))
    jump.id = 'jump-' + m.id
    const more = group(t('More actions','その他の操作'))
    more.id = 'more-' + m.id
    const choices = select(t('Change tag','タグ変更'),[...active,...tag.archived ? [tag] : []].map(t => [t.id,t.name]),m.tag)
    choices.id = 'retag-' + m.id
    choices.onchange = () => save({ op:'retag',id:m.id,tag:choices.value })
    const copy = button(t('Copy quote','引用をコピー'),async () => {
      const text = quote.textContent
      if (!confirm(t('Clipboard history may keep this text. Copy?','履歴に残る場合があります。コピーしますか？') + '\n\n' + text)) return
      try { await navigator.clipboard.writeText(text); report(t('Copied','コピーしました')) }
      catch { report(t('Clipboard unavailable','コピーできませんでした')) }
    })
    copy.id = 'copy-' + m.id
    const remove = button(t('Delete','削除'),() => confirm(deletion) && save({ op:'delete',id:m.id }))
    remove.className = 'danger'
    more.append(label(t('Change tag','タグ変更'),choices),label(t('Review status','学習状態'),status),row(copy,remove))
    card.append(row(jump,editor(m.id)),more)
    for (const n of notes.filter(n => n.highlight === m.id)) card.append(editor(m.id,n))
    section.append(card)
  }
  const documentNotes = el('section')
  const notesTitle = el('h2',t('Document notes','文書のメモ'))
  notesTitle.id = 'document-notes'
  notesTitle.tabIndex = -1
  documentNotes.append(notesTitle)
  for (const n of notes.filter(n => !n.highlight)) documentNotes.append(editor(undefined,n))
  documentNotes.append(editor())
  if (state.note && !triggers.some(trigger => trigger.id === 'note-' + state.note?.key)) state.note = undefined
  refreshEditors()
  box.append(section,documentNotes)
  return box
}
