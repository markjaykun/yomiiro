import { tags } from '../reading/library'
import type { Of } from '../reading/edit'
import type { View } from '../reading/protocol'
import { button, el, group, row, select, t, type Save } from './ui'

export function tagEditor(view: View, save: Save) {
  const palette = tags(view.rows)
  const box = group(t('Manage tags','タグを管理'))
  const list = select(t('Tag','タグ'),[['',t('New tag','新しいタグ')], ...palette.map(tag =>
    [tag.id,tag.name + (tag.archived ? t(' · Archived',' · 保管済み') : '')])])
  const fields = el('div')
  const impact = (count:number) => t('Affected highlights across the library · ','ライブラリ全体で影響する項目数 · ') + count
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
    const name = field(t('Name','名前'),el('input'),tag?.name)
    name.maxLength = 512
    const picker = el('input')
    picker.type = 'color'
    field(t('Color','色'),picker,tag?.color ?? '#72bafd')
    const hex = field(t('Hex color','カラーコード'),el('input'),picker.value)
    picker.oninput = () => { hex.value = picker.value }
    hex.oninput = () => { if (/^#[0-9a-f]{6}$/i.test(hex.value)) picker.value = hex.value }
    const description = field(t('Description','説明'),el('textarea'),tag?.description)
    const instruction = field(t('Study instruction · stored locally','学習指示 · ローカル保存'),el('textarea'),tag?.instruction)
    const shortcut = field(t('Shortcut · 0–9 or a–z','ショートカット · 0–9 または a–z'),el('input'),tag?.shortcut)
    shortcut.maxLength = 1
    const order = field(t('Position','表示位置'),el('input'),String(tag ? palette.indexOf(tag)+1 : palette.length+1))
    order.type = 'number'
    order.min = '1'
    order.max = String(palette.length + (tag ? 0 : 1))
    const archived = el('input')
    archived.type = 'checkbox'
    archived.checked = !!tag?.archived
    field(t('Archive tag','タグを保管'),archived)
    const checks = [
      [name,() => !!name.value.trim(),t('Enter a tag name.','タグ名を入力してください。')],
      [hex,() => /^#[0-9a-f]{6}$/i.test(hex.value),t('Enter a six-digit hex color.','6 桁のカラーコードを入力してください。')],
      [shortcut,() => {
        const key = shortcut.value.trim().toLowerCase()
        return !key || (/^[a-z0-9]$/.test(key) && !palette.some(r => r.id !== tag?.id && r.shortcut === key))
      },t('Use a unique shortcut from 0–9 or a–z.','重複しない 0–9 または a–z を使用してください。')],
      [order,() => !!order.value && order.checkValidity(),t('Enter a position in the displayed range.','表示範囲内の位置を入力してください。')],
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
    fields.append(button(t('Save tag','タグを保存'), () => {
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
      if (count && !confirm(impact(count) + t('\nUpdate this tag?','\n変更しますか？'))) return
      return save({ op:'tag',id:tag?.id,name:name.value,color:hex.value,description:description.value,
        instruction:instruction.value,shortcut:key || undefined,order:order.valueAsNumber-1,archived:archived.checked })
    }))
    if (!tag || palette.length === 1) return
    const options = palette.filter(r => !r.archived && r.id !== tag.id)
    const replacement = select(t('Reassign','移動先'),[['',t('Choose tag','タグを選択')],...options.map(r => [r.id,r.name])])
    if (count) field(t('Reassign before deleting','削除前に移動'),replacement)
    const remove = button(t('Delete tag','タグを削除'), () => {
      if (confirm(impact(count) + t('\nPermanently delete this tag?','\nこのタグを完全に削除しますか？')))
        return save({ op:'removeTag',id:tag.id,replacement:replacement.value || undefined })
    })
    remove.disabled = !!count
    replacement.onchange = () => { remove.disabled = !replacement.value }
    fields.append(row(remove))
  }
  list.onchange = () => show(palette.find(tag => tag.id === list.value))
  show()
  box.append(list,fields,button(t('Restore starter tags','初期タグを復元'), () => {
    const total = Object.values(view.counts).reduce((a,b) => a+b,0)
    if (confirm(impact(total) + t('\nReset starter tags and free shortcuts 1–6? Custom tags stay.',
      '\n初期タグを復元し、キー1〜6を戻しますか？追加タグは残ります。'))) return save({ op:'defaults' })
  }))
  return box
}
