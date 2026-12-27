import { t } from '../copy'
import { tags } from '../reading/library'
import type { Of } from '../reading/edit'
import type { View } from '../reading/protocol'
import { button, el, group, row, select, type Save } from './ui'

export function tagEditor(view: Pick<View,'rows'|'counts'>, save: Save) {
  const palette = tags(view.rows)
  const box = group(t('manageTags'))
  const list = select(t('tag'),[['',t('newTag')], ...palette.map(tag =>
    [tag.id,tag.name + (tag.archived ? t('archivedPanel') : '')])])
  const fields = el('div')
  const impact = (count:number) => t('affectedHighlightCount',{count})
  function show(tag?: Of<'tag'>) {
    fields.replaceChildren()
    const count = tag ? view.counts[tag.id] ?? 0 : 0
    function field<T extends HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(text:string, input:T, value?:string) {
      const label = el('label',text)
      if (value !== undefined) input.value = value
      label.append(input)
      fields.append(label)
      return input
    }
    const name = field(t('name'),el('input'),tag?.name)
    name.maxLength = 512
    const picker = el('input')
    picker.type = 'color'
    field(t('color'),picker,tag?.color ?? '#72bafd')
    const hex = field(t('hexColor'),el('input'),picker.value)
    picker.oninput = () => { hex.value = picker.value }
    hex.oninput = () => { if (/^#[0-9a-f]{6}$/i.test(hex.value)) picker.value = hex.value }
    const description = field(t('description'),el('textarea'),tag?.description)
    const instruction = field(t('studyInstructionStoredLocally'),el('textarea'),tag?.instruction)
    const shortcut = field(t('shortcutOrAZ'),el('input'),tag?.shortcut)
    shortcut.maxLength = 1
    const order = field(t('position'),el('input'),String(tag ? palette.indexOf(tag)+1 : palette.length+1))
    order.type = 'number'
    order.min = '1'
    order.max = String(palette.length + (tag ? 0 : 1))
    const archived = el('input')
    archived.type = 'checkbox'
    archived.checked = !!tag?.archived
    field(t('archiveTag'),archived)
    const checks = [
      [name,() => !!name.value.trim(),t('enterATagName')],
      [hex,() => /^#[0-9a-f]{6}$/i.test(hex.value),t('enterASixDigitHex')],
      [shortcut,() => {
        const key = shortcut.value.trim().toLowerCase()
        return !key || (/^[a-z0-9]$/.test(key) && !palette.some(r => r.id !== tag?.id && r.shortcut === key))
      },t('useAUniqueShortcutFrom')],
      [order,() => !!order.value && order.checkValidity(),t('enterAPositionInThe')],
    ] as const
    const validation = checks.map(([input,valid,copy],i) => {
      const error = el('small')
      error.id = 'tag-field-error-'+i
      error.className = 'field-error'
      input.setAttribute('aria-describedby',error.id)
      input.parentElement!.after(error)
      const clear = () => { input.removeAttribute('aria-invalid'); error.textContent = '' }
      input.addEventListener('input',clear)
      if (input === hex) picker.addEventListener('input',clear)
      return {input,valid,copy,error,clear}
    })
    fields.append(button(t('saveTag'), () => {
      const key = shortcut.value.trim().toLowerCase()
      let invalid:HTMLInputElement|undefined
      for (const {input,valid,copy,error,clear} of validation) {
        if (valid()) clear()
        else {
          invalid ??= input
          input.setAttribute('aria-invalid','true')
          error.textContent = copy
        }
      }
      if (invalid) return invalid.focus()
      if (count && !confirm(impact(count) + t('updateThisTag'))) return
      return save({ op:'tag',id:tag?.id,name:name.value,color:hex.value,description:description.value,
        instruction:instruction.value,shortcut:key || undefined,order:order.valueAsNumber-1,archived:archived.checked })
    }))
    if (!tag || palette.length === 1) return
    const options = palette.filter(r => !r.archived && r.id !== tag.id)
    const replacement = select(t('reassign'),[['',t('chooseTag')],...options.map(r => [r.id,r.name])])
    if (count) field(t('reassignBeforeDeleting'),replacement)
    const remove = button(t('deleteTag'), () => {
      if (confirm(impact(count) + t('permanentlyDeleteThisTag')))
        return save({ op:'removeTag',id:tag.id,replacement:replacement.value || undefined })
    })
    remove.disabled = !!count
    replacement.onchange = () => { remove.disabled = !replacement.value }
    fields.append(row(remove))
  }
  list.onchange = () => show(palette.find(tag => tag.id === list.value))
  show()
  box.append(list,fields,button(t('restoreStarterTags'), () => {
    const total = Object.values(view.counts).reduce((a,b) => a+b,0)
    if (confirm(impact(total) + t('resetStarterTagsAndFree'))) return save({ op:'defaults' })
  }))
  return box
}
