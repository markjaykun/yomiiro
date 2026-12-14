import { el, label, select, t } from '../panel/ui'
import { statuses } from '../reading/library'
import type { Of } from '../reading/edit'
export { el,t,select,button,label } from '../panel/ui'
export const byId = (id:string) => document.getElementById(id)!
export const dialog = document.querySelector('dialog')!
let opener:HTMLElement|undefined
export function line(...items:HTMLElement[]) {
  const box = el('div')
  box.className = 'line'
  box.append(...items)
  return box
}
export function input(type:string, value = '') {
  const field = el('input')
  field.type = type
  field.value = value
  return field
}
export function modal(title:string) {
  const h = el('h2',title)
  h.id = 'dialogTitle'
  h.tabIndex = -1
  const body = el('div')
  body.className = 'dialog-body'
  return { body, open(footer:HTMLElement, first:HTMLElement = h, exporting = false) {
    if (!dialog.open) opener = document.activeElement instanceof HTMLElement ? document.activeElement : undefined
    dialog.classList.toggle('export',exporting)
    dialog.replaceChildren(h,body,footer)
    if (!dialog.open) dialog.showModal()
    first.focus()
  } }
}
dialog.oncancel = event => { if (dialog.getAttribute('aria-busy') === 'true') event.preventDefault() }
dialog.addEventListener('click',event => {
  if (event.target instanceof Element && event.target.closest('button[aria-disabled="true"]')) {
    event.preventDefault()
    event.stopImmediatePropagation()
  }
},true)
dialog.onclose = () => {
  if (dialog.open) return
  dialog.replaceChildren()
  if (!document.activeElement || document.activeElement === document.body)
    (opener?.getClientRects().length ? opener : document.querySelector('h1'))?.focus()
  opener = undefined
}
export const statusNames = [t('Unreviewed','未確認'),t('Reviewing','復習中'),t('Understood','理解済み'),t('Archived','保管済み')]
export const states = statuses.map((s,i) => [s,statusNames[i]!])
export const title = (doc:Of<'document'>) => doc.title || doc.link || t('Document ','文書 ') + doc.id.slice(-8)
export function dropdown(parent:HTMLElement,caption:string,options:string[][],initial = '') {
  const field = select(caption,options,initial)
  parent.append(label(caption,field))
  return field
}
