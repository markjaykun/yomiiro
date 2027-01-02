import { onEnter, shortcut } from '../review/shortcuts'
import { learningButton } from '../review/learning-ui'
import { read } from '../library/database'
import { ask } from '../review/ask'
import { catalog } from '../review/catalog'
import { t } from '../copy'
import { statuses, tags } from '../reading/library'
import type { Of } from '../reading/edit'
import type { View } from '../reading/protocol'
import { button, el, group, label, row, select, type Save } from './ui'

const names = [t('unreviewed'),t('reviewing'),t('understood'),t('archived')]
const states = statuses.map((id,i) => [id,names[i]!])
const deletion = t('deletePermanentlyThisCannotBe')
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

function question(view:View, report:(s:string) => void, selected:Iterable<string>, caption = t('askAi')) {
  const trigger = button(caption,async () => {
    const ids = new Set(selected)
    try {
      const snapshot = await read()
      if (!trigger.isConnected || trigger.closest('[inert]')) return
      if (snapshot.revision !== view.revision) return report(t('staleQuestion'))
      ask(catalog(snapshot.rows),snapshot.revision,ids)
    } catch { report(t('couldntLoadTheLibrary')) }
  })
  return trigger
}

export function studyActions(view:View,report:(s:string) => void) {
  const latest = passages(view).filter(item => item.attached)
    .sort((a,b) => b.mark.created-a.mark.created || a.mark.id.localeCompare(b.mark.id))[0]
  const actions = row()
  if (latest) {
    const ask = question(view,report,[latest.mark.id],t('askLatest'))
    ask.id = 'ask-latest'
    ask.setAttribute('aria-describedby','quote-'+latest.mark.id)
    actions.append(ask)
  }
  if (latest || view.rows.some(r => r.type === 'highlight')) {
    actions.append(button(t('importAiResponse'),async () => {
      try { await chrome.tabs.create({url:'library.html#import'}) }
      catch { report(t('importFromLibrary')) }
    }))
  }
  return actions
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
    const caption = old ? t('editNote') : t('addANote')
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
      const submit = button(t('saveNote'),() => {
        if (!draft.text.trim()) {
          field.setAttribute('aria-invalid','true')
          error.textContent = t('enterANote')
          field.focus()
          return
        }
        return save({ op:'note',id:old?.id,highlight,text:draft.text })
      })
      submit.className = 'primary'
      submit.id = 'save-note-' + key
      const cancel = button(t('cancel'),() => {
        state.note = undefined
        draw()
        refreshEditors()
        trigger.focus()
      })
      cancel.id = 'cancel-note-' + key
      controls.append(submit,cancel)
      if (old) {
        const remove = button(t('deleteNote'),() => confirm(deletion) && save({ op:'delete',id:old.id }))
        remove.className = 'danger'
        remove.id = 'remove-note-' + key
        controls.append(remove)
      }
      block.append(label(highlight ? t('privatePassageNote') :
        t('privateDocumentNote'),field),error,controls)
      if (focus) field.focus()
    }
    draw()
    return block
  }
  refreshEditors = () => {
    for (const trigger of triggers) trigger.setAttribute('aria-disabled',String(!!state.note))
  }
  const section = el('section')
  const title = el('h2',t('passageCount',{count:items.length}))
  title.id = 'passages'
  title.tabIndex = -1
  section.append(title)
  if (!items.length) section.append(el('p',t('noHighlightsOnThisPage')))
  const stats = statuses.map((s,i) => names[i] + ' ' + items.filter(p => p.mark.status === s).length)
  if (items.length) {
    const summary = el('small')
    summary.className = 'passage-status-counts'
    stats.forEach((item,i) => {
      const last = i === stats.length-1
      summary.append(el('span',item + (last ? '' : ' ·')))
      if (!last) summary.append(' ')
    })
    section.append(summary)
  }
  const bulk = select(t('bulkStatus'),states)
  const apply = button(t('applyToSelected'),() => state.selected.size &&
    save({ op:'status',ids:[...state.selected],status:bulk.value as Of<'highlight'>['status'] }))
  const count = el('small')
  count.setAttribute('role','status')
  const askChecked = question(view,report,state.selected)
  shortcut(askChecked)
  const bar = row(count,label(t('bulkStatus'),bulk),apply,askChecked)
  function selection() {
    bar.hidden = !state.selected.size
    count.textContent = t('selectedCount',{count:state.selected.size})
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
  if (attached.length) section.append(row(button(t('previous'),() => move(-1)),
    button(t('next'),() => move(1))))
  for (const {mark:m,parts,attached} of items) {
    const card = el('article')
    card.className = 'highlight-card'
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
    onEnter(check,() => { if (check.checked) askChecked.click() })
    check.onchange = () => { if (check.checked) state.selected.add(m.id); else state.selected.delete(m.id); selection() }
    const status = select(t('reviewStatus'),states,m.status)
    status.id = 'status-' + m.id
    status.onchange = () => save({ op:'status',ids:[m.id],status:status.value as typeof m.status })
    card.append(row(tagName,el('small',names[statuses.indexOf(m.status)]),label(t('selectPassage'),check)),quote)
    if (!attached) {
      const warning = el('small',t('detachedSelectTheOriginalPassage'))
      warning.className = 'missing'
      card.append(warning)
    }
    const jump = attached ? button(t('jump'),() => save({ op:'jump',id:m.id })) :
      button(t('reconnect'),() => confirm(t('replaceAllRangesWithThe')) && save({ op:'capture',tag:m.tag,reconnect:m.id }))
    jump.id = 'jump-' + m.id
    const more = group(t('moreActions'))
    more.id = 'more-' + m.id
    const choices = select(t('changeTag'),[...active,...tag.archived ? [tag] : []].map(t => [t.id,t.name]),m.tag)
    choices.id = 'retag-' + m.id
    choices.onchange = () => save({ op:'retag',id:m.id,tag:choices.value })
    const copy = button(t('copyQuote'),async () => {
      const text = quote.textContent
      if (!confirm(t('clipboardHistoryMayKeepThis') + '\n\n' + text)) return
      try { await navigator.clipboard.writeText(text); report(t('copied')) }
      catch { report(t('clipboardUnavailable')) }
    })
    copy.id = 'copy-' + m.id
    const remove = button(t('delete'),() => confirm(deletion) && save({ op:'delete',id:m.id }))
    remove.className = 'danger'
    more.append(label(t('changeTag'),choices),label(t('reviewStatus'),status),row(copy,remove))
    card.append(row(jump,editor(m.id),question(view,report,[m.id]),
      learningButton(m.id,view.revision,view.learningCounts?.[m.id] ?? 0,report)),more)
    for (const n of notes.filter(n => n.highlight === m.id)) card.append(editor(m.id,n))
    section.append(card)
  }
  const documentNotes = el('section')
  const notesTitle = el('h2',t('documentNotes'))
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
