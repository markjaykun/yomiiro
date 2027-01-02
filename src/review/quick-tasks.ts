import { t } from '../copy'
import { taskPreferences, type TaskChange, type TaskPreferences } from './task-preferences'
import { button, el, input, label, line, select } from './ui'

export function quickTasks(template:HTMLSelectElement, choose:(id:string) => void) {
  const names = new Map(Array.from(template.options,o => [o.value,o.text]))
  const shortcuts = line()
  shortcuts.classList.add('quick-tasks')
  const settings = el('section')
  settings.hidden = true
  const toggle = button(t('taskShortcuts'),() => {
    settings.hidden = !settings.hidden
    toggle.setAttribute('aria-expanded',String(!settings.hidden))
  })
  toggle.setAttribute('aria-expanded','false')
  const slot = select(t('pinTask'),[])
  const recent = input('checkbox')
  const error = el('small')
  error.setAttribute('role','alert')
  settings.append(label(t('pinTask'),slot),label(t('recentTasks'),recent),error)
  let state:TaskPreferences|undefined
  function refresh() {
    shortcuts.hidden = !shortcuts.childElementCount
    slot.value = String((state?.pins.indexOf(template.value) ?? -1)+1)
  }
  function render(value:TaskPreferences) {
    state = value
    shortcuts.replaceChildren()
    slot.replaceChildren(new Option(t('noShortcut'),'0'))
    value.pins.forEach((id,i) => {
      const key = 'Alt+Shift+'+(i+1)
      const name = id && names.get(id)
      slot.add(new Option(name ? key+' · '+name : key,String(i+1)))
      if (!id || !name) return
      const pin = button(name,() => choose(id))
      pin.setAttribute('aria-keyshortcuts',key)
      pin.append(el('kbd',key))
      shortcuts.append(pin)
    })
    recent.checked = value.recent !== null
    for (const id of value.recent ?? []) {
      const name = names.get(id)
      if (name && !value.pins.includes(id)) shortcuts.append(button(t('recentTask',{name}),() => choose(id)))
    }
    refresh()
  }
  async function save(change?:TaskChange) {
    slot.disabled = recent.disabled = true
    error.textContent = ''
    try { render(await taskPreferences(change)) }
    catch {
      error.textContent = t('taskFailed')
      if (state) render(state)
    }
    finally { slot.disabled = recent.disabled = !state }
  }
  slot.onchange = () => save({pin:template.value,slot:Number(slot.value)})
  recent.onchange = () => save({remember:recent.checked})
  refresh()
  void save()
  function keydown(event:KeyboardEvent) {
    if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey ||
        event.repeat || event.isComposing || event.defaultPrevented || !/^Digit[123]$/.test(event.code)) return
    const id = state?.pins[Number(event.code.slice(-1))-1]
    if (!id || !names.has(id)) return
    event.preventDefault()
    choose(id)
  }
  return { shortcuts,toggle,settings,refresh,keydown,
    copied(id:string) {
      if (state?.recent && id !== 'custom') void save({copied:id})
    },
  }
}
