import type { Action } from '../reading/protocol'
export type Save = (action: Action) => Promise<void>
const ja = navigator.language.startsWith('ja')
document.documentElement.lang = ja ? 'ja' : 'en'
export const t = (en: string,jp: string) => ja ? jp : en
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, value = '') {
  const item = document.createElement(tag)
  item.textContent = value
  return item
}
export function row(...items: HTMLElement[]) {
  const box = el('div')
  box.className = 'row'
  box.append(...items)
  return box
}
export function button(label: string, click: () => unknown, color?: string) {
  const b = el('button',label)
  if (color) { b.className = 'swatch'; b.style.setProperty('--tag',color) }
  b.onclick = click
  return b
}
export function select(label: string, options: string[][], value?: string) {
  const field = el('select')
  field.setAttribute('aria-label',label)
  for (const [id,name] of options) field.add(new Option(name,id))
  if (value) field.value = value
  return field
}
export function group(title: string) {
  const box = el('details')
  box.append(el('summary',title))
  return box
}
export function label(text:string,field:HTMLElement) {
  const container = el('label',text)
  container.append(field)
  return container
}
