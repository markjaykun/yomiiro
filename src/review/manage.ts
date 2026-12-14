import { t } from '../copy'
import { tagEditor } from '../panel/tags'
import { edit, statuses } from '../reading/library'
import type { Row } from '../library/records'
import { organize, type Edit } from './organize'
import type { Catalog } from './catalog'
import { button, dialog, dropdown, el, input, label, line, modal, select, states } from './ui'

export type Commit = (build:(rows:Row[]) => Row[], onError?:() => void) => Promise<boolean>
export function tools(catalog:() => Catalog,captureCommit:() => Commit) {
  const close = () => button(t('close'),() => dialog.close())
  const collections = button(t('collections'),() => {
    const c = catalog()
    const commit = captureCommit()
    const {body,open} = modal(t('collections'))
    const create = t('createCollection')
    const edit = t('editCollection')
    const list = c.collections.map(g => [g.id,g.name])
    const chosen = dropdown(body,t('collection'),[['',create],...list])
    const name = input('text')
    name.required = true
    name.maxLength = 512
    const nameError = el('small')
    const formError = el('small')
    const nameField = label(t('name'),name)
    body.append(nameField)
    const parent = dropdown(body,t('parent'),[['',t('none')],...list])
    nameError.id = 'collection-name-error'
    nameError.className = 'field-error'
    name.setAttribute('aria-describedby',nameError.id)
    nameField.after(nameError)
    name.oninput = () => { name.removeAttribute('aria-invalid'); nameError.textContent = '' }
    formError.className = 'field-error'
    formError.setAttribute('role','status')
    body.append(formError)
    const failed = () => { formError.textContent = t('couldntSaveCollectionChangesClose') }
    const save = button(create,() => {
      if (!name.value.trim()) {
        nameError.textContent = t('enterACollectionName')
        name.setAttribute('aria-invalid','true')
        name.focus()
        return
      }
      return commit(rows => organize(rows,{
        op:'collection',id:chosen.value || undefined,name:name.value,parent:parent.value || undefined,
      }),failed)
    })
    save.className = 'primary'
    const remove = button(t('removeCollection'),() => {
      if (chosen.value && confirm(t('removeThisCollectionDocumentsStay')))
        return commit(rows => organize(rows,{op:'remove',id:chosen.value}),failed)
    })
    remove.className = 'danger'
    remove.disabled = true
    chosen.onchange = () => {
      const old = c.collections.find(g => g.id === chosen.value)
      name.value = old?.name ?? ''
      const parents = new Map(c.collections.map(g => [g.id,g.parent]))
      const canParent = (id:string) => {
        for (let ancestor:string|undefined = id; ancestor; ancestor = parents.get(ancestor))
          if (ancestor === old?.id) return false
        return true
      }
      for (const option of parent.options) option.disabled = !canParent(option.value)
      parent.value = old?.parent ?? ''
      remove.disabled = !old
      save.textContent = old ? edit : create
      name.removeAttribute('aria-invalid')
      nameError.textContent = ''
      formError.textContent = ''
    }
    open(line(save,remove,close()),chosen)
  })
  const tags = button(t('tags'),() => {
    const c = catalog()
    const commit = captureCommit()
    const {body,open} = modal(t('tags'))
    const counts:Record<string,number> = {}
    for (const {tag} of c.entries) counts[tag.id] = (counts[tag.id] ?? 0)+1
    const editor = tagEditor({version:'',site:'',rows:[...c.tags.values()],live:{},counts,undo:false,incomplete:false},
      async cmd => {
        if (cmd.op === 'tag' || cmd.op === 'removeTag' || cmd.op === 'defaults')
          await commit(rows => edit(rows,'',cmd,document.documentElement.lang === 'ja'))
      })
    editor.open = true
    body.append(editor)
    open(line(close()))
  })
  return [collections,tags]
}

export function bulk(c:Catalog,docs:boolean,ids:Set<string>,commit:Commit) {
  function apply(cmd:Edit) {
    if (!ids.size) return alert(t('selectItemsFirst'))
    if (confirm(t('applyToSelectedItemsCount')+ids.size))
      return commit(rows => organize(rows,cmd))
  }
  if (docs) {
    const collection = select(t('collection'),c.collections.map(g => [g.id,g.name]))
    const membership = (add:boolean) => apply({op:'membership',documents:[...ids],collection:collection.value,add})
    return c.collections.length ? [collection,button(t('addToCollection'),() => membership(true)),
      button(t('removeFromCollection'),() => membership(false))] : []
  }
  const status = select(t('reviewStatus'),states)
  const tag = select(t('tag'),[...c.tags.values()].filter(t => !t.archived).map(t => [t.id,t.name]))
  return [status,button(t('setStatus'),() => apply({op:'review',ids:[...ids],
    status:statuses[status.selectedIndex]})),tag,button(t('retag'),() =>
    apply({op:'review',ids:[...ids],tag:tag.value}))]
}
