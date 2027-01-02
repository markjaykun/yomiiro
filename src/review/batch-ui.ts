import { t } from '../copy'
import { onEnter, shortcut } from './shortcuts'
import { clearBatches, readBatches, requireBatch } from './batch-store'
import { applyResponse, matchResponse, parseResponse } from './batch'
import type { Catalog } from './catalog'
import type { Commit } from './manage'
import { button, dialog, el, input, label, line, modal } from './ui'

export function importResponse(c:Catalog,commit:Commit) {
  if (dialog.open) return
  const {body,open} = modal(t('importAiResponse'))
  body.classList.add('ask','learning')
  const source = el('textarea')
  source.rows = 8
  source.maxLength = 1_048_576
  source.spellcheck = false
  const intro = el('div')
  intro.append(el('p',t('importHint')),label(t('responseJson'),source))
  const error = el('p')
  error.setAttribute('role','alert')
  const list = el('section')
  list.hidden = true
  body.append(intro,error,list)
  const footer = line()
  const cancel = button(t('cancel'),() => dialog.close())
  let run = 0
  const inspect = button(t('reviewResponse'),async () => {
    const generation = ++run
    error.textContent = ''
    list.replaceChildren()
    let response
    try { response = parseResponse(source.value) }
    catch {
      source.setAttribute('aria-invalid','true')
      error.textContent = t('invalidJsonReply')
      source.focus()
      return
    }
    try {
      const matches = await matchResponse(c,await readBatches(),response)
      if (generation !== run || !dialog.open || !body.isConnected) return
      const checked = new Set<number>()
      const save = button(t('saveSelectedExplanations'),async () => {
        if (!checked.size) return
        await commit(rows => applyResponse(rows,matches.filter((_,i) => checked.has(i))),
          () => { error.textContent = t('batchImportFailed') },requireBatch(response.sessionRef))
      })
      save.disabled = true
      shortcut(save)
      save.className = 'primary'
      for (const [i,match] of matches.entries()) {
        const card = el('section')
        const box = input('checkbox')
        onEnter(box,() => save.click())
        box.disabled = !match.available || match.duplicate
        box.onchange = () => {
          if (box.checked) checked.add(i); else checked.delete(i)
          save.disabled = checked.size === 0
        }
        card.append(label(t('approveReference',{ref:match.ref}),box))
        if (match.entry) card.append(el('blockquote',match.entry.segments.map(s => s.quote).join(' … ')))
        if (!match.available) card.append(el('strong',t('batchStale')))
        else if (match.duplicate) card.append(el('strong',t('duplicateExplanation')))
        card.append(el('p',match.draft.explanation))
        if (match.draft.question) card.append(el('strong',t('remainingQuestion')),el('p',match.draft.question))
        list.append(card)
      }
      intro.hidden = true
      list.hidden = false
      footer.replaceChildren(save,button(t('changeOptions'),reset),cancel)
      const first = list.querySelector<HTMLInputElement>('input:not(:disabled)')
      list.tabIndex = -1
      const target = first ?? list
      target.focus()
    } catch {
      if (generation === run && body.isConnected) error.textContent = t('invalidAiResponse')
    }
  })
  const clear = button(t('clearBatchReferences'),async () => {
    if (!confirm(t('clearBatchConfirm'))) return
    try { await clearBatches(); reset(); error.textContent = t('batchReferencesCleared') }
    catch { error.textContent = t('batchSaveFailed') }
  })
  function reset() {
    run++
    error.textContent = ''
    source.removeAttribute('aria-invalid')
    intro.hidden = false
    list.hidden = true
    list.replaceChildren()
    footer.replaceChildren(inspect,clear,cancel)
    source.focus()
  }
  shortcut(inspect)
  onEnter(source,() => inspect.click())
  source.oninput = () => { source.removeAttribute('aria-invalid'); run++; error.textContent = '' }
  footer.append(inspect,clear,cancel)
  open(footer,source,true)
}
