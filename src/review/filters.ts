import type { Catalog, Filter } from './catalog'
import { byId,button,dropdown,el,input,label,states,t,title } from './ui'

export const clearFilters = t('Clear filters','絞り込みを解除')
export const searchLabel = t('Search highlights and notes','ハイライトとメモを検索')
export const kinds = {
  web:t('Web page','ウェブページ'),chat:t('Chat','チャット'),local:t('Local document','ローカル文書'),pdf:'PDF',
}
const all = ['',t('All','すべて')]
const facets = byId('filters')
const chips = byId('chips')
const summary = document.querySelector<HTMLElement>('#filter-panel summary')!
summary.textContent = t('Filters','絞り込み')

export function showFilters(c:Catalog,filter:Filter,change:() => void,clear:() => void) {
  const focus = facets.contains(document.activeElement) || chips.contains(document.activeElement)
    ? document.activeElement?.id : undefined
  const previous = new Map([...facets.querySelectorAll<HTMLOptionElement>('option[value]')].map(o => [o.value,o.text]))
  const previousCollections = new Map([...facets.querySelectorAll('input[type=checkbox]')].map(box =>
    [box.id,box.parentElement?.textContent ?? '']))
  const active:[HTMLElement,string,() => void][] = []
  facets.replaceChildren()
  const sites = new Set(c.documents.flatMap(d => d.link ? [new URL(d.link).host] : []))
  function facet(field:'site'|'tag'|'status'|'document'|'kind',caption:string,options:string[][]) {
    const value = filter[field]
    if (value && !options.some(([id]) => id === value))
      options.push([value,previous.get(value) ?? caption])
    const control = dropdown(facets,caption,[all,...options],value)
    control.id = 'filter-'+field
    control.onchange = () => { filter[field] = control.value || undefined; change() }
    if (value) active.push([control,control.selectedOptions[0]!.text,() => {
      filter[field] = undefined
      control.value = ''
    }])
  }
  facet('tag',t('Tag','タグ'),[...c.tags.values()].map(r => [r.id,r.name]))
  facet('status',t('Status','状態'),[...states,['queue',t('Review queue','復習待ち')],['detached',t('Detached','未接続')]])
  facet('kind',t('Document kind','文書の種類'),Object.entries(kinds))
  facet('site',t('Saved site','保存サイト'),[...sites].map(site => [site,site]))
  facet('document',t('Document','文書'),c.documents.map(d => [d.id,title(d)]))
  for (const field of ['from','until'] as const) {
    const date = input('date')
    date.id = 'filter-'+field
    const value = filter[field]
    if (value !== undefined) {
      const day = new Date(value)
      if (field === 'until') day.setDate(day.getDate()-1)
      date.value = [day.getFullYear(),day.getMonth()+1,day.getDate()].map(n => String(n).padStart(2,'0')).join('-')
      active.push([date,date.value,() => { filter[field] = undefined; date.value = '' }])
    }
    date.onchange = () => {
      const local = new Date(date.value+'T00:00:00')
      if (field === 'until') local.setDate(local.getDate()+1)
      filter[field] = date.value ? local.getTime() : undefined
      change()
    }
    facets.append(label(field === 'from' ? t('From','開始日') : t('Through','終了日'),date))
  }
  const oldest = t('Oldest','古い順')
  const order = dropdown(facets,t('Activity','更新順'),[['',t('Newest','新しい順')],['old',oldest]],filter.oldest ? 'old' : '')
  order.id = 'filter-order'
  order.onchange = () => { filter.oldest = !!order.value; change() }
  if (filter.oldest) active.push([order,oldest,() => { filter.oldest = false; order.value = '' }])

  const checked = new Set(filter.collections)
  const groups = new Map(c.collections.map(g => [g.id,g.name]))
  for (const id of checked) if (!groups.has(id))
    groups.set(id,previousCollections.get('collection-'+id) ?? t('Collection','コレクション'))
  if (groups.size) {
    const collection = el('fieldset')
    collection.append(el('legend',t('Collections','コレクション')))
    for (const [id,name] of groups) {
      const box = input('checkbox')
      box.id = 'collection-'+id
      box.checked = checked.has(id)
      box.onchange = () => {
        if (box.checked) checked.add(id)
        else checked.delete(id)
        filter.collections = [...checked]
        change()
      }
      if (box.checked) active.push([box,name,() => {
        checked.delete(id)
        filter.collections = [...checked]
        box.checked = false
      }])
      collection.append(label(name,box))
    }
    facets.append(collection)
  }
  chips.replaceChildren()
  for (const [control,name,remove] of active) {
    const chip = button(name,() => {
      remove()
      change()
      const next = byId(control.id)
      if (summary.parentElement instanceof HTMLDetailsElement && summary.parentElement.open && next) next.focus()
      else (chips.querySelector('button') ?? summary).focus()
    })
    chip.id = 'chip-'+control.id
    chip.setAttribute('aria-label',t(`Remove filter: ${name}`,`絞り込みを解除：${name}`))
    chips.append(chip)
  }
  if (active.length || filter.query?.trim()) {
    const reset = button(clearFilters,() => { clear(); byId('library-search').focus() })
    reset.className = 'clear'
    reset.id = 'clear-filters'
    chips.append(reset)
  }
  if (focus) (byId(focus) ?? summary).focus()
}
