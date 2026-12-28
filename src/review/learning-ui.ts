import { ask } from './ask'
import { t } from '../copy'
import { limit } from '../backup'
import { read, replace } from '../library/database'
import { serialize } from '../library/payload'
import type { Of } from '../reading/edit'
import { catalog, type Entry } from './catalog'
import { changeLearning, sourceKey, type Draft } from './learning'
import { button, dialog, el, label, line, modal } from './ui'

export function learningButton(id:string,revision:string,count:number,report:(s:string) => void) {
  const trigger = button(count ? t('explanationCount',{count}) : t('addExplanation'),async () => {
    try {
      const snapshot = await read()
      const c = catalog(snapshot.rows)
      const entry = c.entries.find(e => e.mark.id === id)
      if (!entry || revision !== snapshot.revision) return report(t('staleQuestion'))
      const source = await sourceKey(entry)
      if (!trigger.isConnected || trigger.closest('[inert]') || dialog.open) return
      show(entry,source,item => {
        dialog.close()
        ask(c,revision,[id],item)
      },async (draft,old) => {
        const rows = changeLearning(snapshot.rows,id,source,draft,old)
        if (new TextEncoder().encode(serialize(rows)).length > limit) throw Error()
        await replace(revision,rows)
        const changes = new BroadcastChannel('library-revision')
        changes.postMessage('changed')
        changes.close()
        report(t('updatedLocally'))
      })
    } catch { report(t('couldntLoadTheLibrary')) }
  })
  trigger.className = 'learning-button'
  return trigger
}

function show(entry:Entry,source:string,resume:(item:Of<'learning'>) => void,
  commit:(draft?:Draft,id?:string) => Promise<void>) {
  const {body,open} = modal(entry.learning.length ? t('explanationCount',{count:entry.learning.length}) : t('addExplanation'))
  body.classList.add('ask','learning')
  const quote = el('blockquote',entry.segments.map(s => s.quote).join(' … '))
  const area = el('section')
  const error = el('p')
  error.setAttribute('role','alert')
  const footer = line()
  body.append(quote,area,error)
  const close = button(t('close'),() => dialog.close())
  let busy = false
  async function save(draft?:Draft,id?:string) {
    if (busy || !body.isConnected) return
    busy = true
    dialog.setAttribute('aria-busy','true')
    const buttons = [...dialog.querySelectorAll('button')]
    buttons.forEach(b => b.setAttribute('aria-disabled','true'))
    try {
      await commit(draft,id)
      if (body.isConnected) dialog.close()
    } catch {
      error.textContent = t('learningFailed')
      error.scrollIntoView({block:'nearest'})
    } finally {
      buttons.forEach(b => b.removeAttribute('aria-disabled'))
      dialog.removeAttribute('aria-busy')
      busy = false
    }
  }
  function list() {
    area.replaceChildren()
    error.textContent = ''
    for (const item of entry.learning) {
      const block = el('section')
      const actions = line()
      if (item.source !== source) block.append(el('strong',t('changedSource')))
      else actions.append(button(t('followUp'),() => resume(item)),button(t('editExplanation'),() => edit(item)))
      const remove = button(t('delete'),() => confirm(t('deletePermanentlyThisCannotBe')) && save(undefined,item.id))
      remove.className = 'danger'
      actions.append(remove)
      block.append(el('small',new Date(item.updated).toLocaleDateString()),el('p',item.explanation))
      if (item.question) block.append(el('strong',t('remainingQuestion')),el('p',item.question))
      block.append(actions)
      area.append(block)
    }
    const add = button(t('addExplanation'),() => edit())
    footer.replaceChildren(add,close)
    open(footer)
    body.scrollTop = 0
  }
  function edit(old?:Of<'learning'>) {
    const field = (value:string,rows:number,max:number) => {
      const input = el('textarea')
      input.rows = rows
      input.maxLength = max
      input.spellcheck = false
      input.value = value
      return input
    }
    const answer = field(old?.explanation ?? '',5,131072)
    const next = field(old?.question ?? '',2,8192)
    const submit = button(t('saveExplanation'),() => {
      const explanation = answer.value.trim()
      const question = next.value.trim()
      if (!explanation || entry.learning.some(a => a.id !== old?.id && a.source === source &&
          a.explanation === explanation && a.question === question)) {
        error.textContent = t(explanation ? 'duplicateExplanation' : 'emptyExplanation')
        answer.focus()
        error.scrollIntoView({block:'nearest'})
        return
      }
      void save({explanation,question},old?.id)
    })
    const mac = navigator.platform.startsWith('Mac')
    submit.className = 'primary'
    submit.setAttribute('aria-keyshortcuts',mac ? 'Meta+Enter' : 'Control+Enter')
    submit.append(el('kbd',mac ? '⌘Enter' : 'Ctrl+Enter'))
    for (const field of [answer,next]) field.onkeydown = e => {
      if (!e.altKey && !e.shiftKey && !e.repeat && !e.isComposing && e.key === 'Enter' &&
        (mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey)) {
        e.preventDefault()
        submit.click()
      }
    }
    error.textContent = ''
    area.oninput = () => { error.textContent = '' }
    area.replaceChildren(el('small',t('learningHint')),label(t('explanation'),answer),label(t('optionalQuestion'),next))
    footer.replaceChildren(submit,button(t('cancel'),() => entry.learning.length ? list() : dialog.close()))
    open(footer,answer)
  }
  if (entry.learning.length) list()
  else edit()
}
