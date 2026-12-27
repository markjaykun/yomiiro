import { t } from '../copy'
import type { Catalog, Filter } from './catalog'
import { byId,button,dropdown,el,input,label,states,title } from './ui'

export const clearFilters = t('clearFilters')
export const searchLabel = t('searchHighlightsAndNotes')
export const kinds = {
  web:t('webPage'),chat:t('chat'),local:t('localDocument'),pdf:'PDF',
}
const all = ['',t('all')]
const facets = byId('filters')
const chips = byId('chips')
const summary = document.querySelector<HTMLElement>('#filter-panel summary')!
summary.textContent = t('filters')

export function showFilters(c:Catalog,filter:Filter,change:() => void,clear:() => void) {
  const focus = facets.contains(document.activeElement) || chips.contains(document.activeElement)
    ? document.activeElement?.id : undefined
  const previous = new Map([...facets.querySelectorAll<HTMLOptionElement>('option[value]')].map(o => [o.value,o.text]))
  const previousCollections = new Map([...facets.querySelectorAll('input[type=checkbox]')].map(box =>
    [box.id,box.parentElement?.textContent ?? '']))
  const active:[HTMLElement,string,() => void][] = []
  facets.replaceChildren()
  const sites = new Set(c.documents.flatMap(d => d.link ? [new URL(d.link).host] : []))
  function facet(field:'learning'|'site'|'tag'|'status'|'document'|'kind',caption:string,options:string[][]) {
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
  facet('tag',t('tag'),[...c.tags.values()].map(r => [r.id,r.name]))
  facet('status',t('status'),[...states,['queue',t('reviewQueue')],['detached',t('detached')]])
  facet('learning',t('learningFilter'),[['saved',t('withExplanations')],['open',t('withQuestions')]])
  facet('kind',t('documentKind'),Object.entries(kinds))
  facet('site',t('savedSite'),[...sites].map(site => [site,site]))
  facet('document',t('document'),c.documents.map(d => [d.id,title(d)]))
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
    facets.append(label(field === 'from' ? t('from') : t('through'),date))
  }
  const oldest = t('oldest')
  const order = dropdown(facets,t('activity'),[['',t('newest')],['old',oldest]],filter.oldest ? 'old' : '')
  order.id = 'filter-order'
  order.onchange = () => { filter.oldest = !!order.value; change() }
  if (filter.oldest) active.push([order,oldest,() => { filter.oldest = false; order.value = '' }])

  const checked = new Set(filter.collections)
  const groups = new Map(c.collections.map(g => [g.id,g.name]))
  for (const id of checked) if (!groups.has(id))
    groups.set(id,previousCollections.get('collection-'+id) ?? t('collection'))
  if (groups.size) {
    const collection = el('fieldset')
    collection.append(el('legend',t('collections')))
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
    chip.setAttribute('aria-label',t('removeNamedFilter',{name}))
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
