import { tagEditor } from '../panel/tags'
import { edit, statuses } from '../reading/library'
import type { Row } from '../library/records'
import { organize, type Edit } from './organize'
import type { Catalog } from './catalog'
import { button, dialog, dropdown, el, input, label, line, modal, select, states, t } from './ui'

export type Commit = (build:(rows:Row[]) => Row[], onError?:() => void) => Promise<boolean>
export function tools(catalog:() => Catalog,captureCommit:() => Commit) {
  const close = () => button(t('Close','閉じる'),() => dialog.close())
  const collections = button(t('Collections','コレクション'),() => {
    const c = catalog()
    const commit = captureCommit()
    const {body,open} = modal(t('Collections','コレクション'))
    const create = t('Create collection','コレクションを作成')
    const edit = t('Edit collection','コレクションを編集')
    const list = c.collections.map(g => [g.id,g.name])
    const chosen = dropdown(body,t('Collection','コレクション'),[['',create],...list])
    const name = input('text')
    name.required = true
    name.maxLength = 512
    const nameError = el('small')
    const formError = el('small')
    const nameField = label(t('Name','名前'),name)
    body.append(nameField)
    const parent = dropdown(body,t('Parent','親'),[['',t('None','なし')],...list])
    nameError.id = 'collection-name-error'
    nameError.className = 'field-error'
    name.setAttribute('aria-describedby',nameError.id)
    nameField.after(nameError)
    name.oninput = () => { name.removeAttribute('aria-invalid'); nameError.textContent = '' }
    formError.className = 'field-error'
    formError.setAttribute('role','status')
    body.append(formError)
    const failed = () => { formError.textContent = t('Couldn’t save collection changes. Close and try again.',
      'コレクションの変更を保存できませんでした。閉じて再試行してください。') }
    const save = button(create,() => {
      if (!name.value.trim()) {
        nameError.textContent = t('Enter a collection name.','コレクション名を入力してください。')
        name.setAttribute('aria-invalid','true')
        name.focus()
        return
      }
      return commit(rows => organize(rows,{
        op:'collection',id:chosen.value || undefined,name:name.value,parent:parent.value || undefined,
      }),failed)
    })
    save.className = 'primary'
    const remove = button(t('Remove collection','コレクションを削除'),() => {
      if (chosen.value && confirm(t('Remove this collection? Documents stay in the library.',
        'コレクションを削除しますか？文書は残ります。')))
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
  const tags = button(t('Tags','タグ'),() => {
    const c = catalog()
    const commit = captureCommit()
    const {body,open} = modal(t('Tags','タグ'))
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
    if (!ids.size) return alert(t('Select items first.','項目を選択してください。'))
    if (confirm(t('Apply to selected items? Count · ','選択した項目を更新しますか？ 件数 · ')+ids.size))
      return commit(rows => organize(rows,cmd))
  }
  if (docs) {
    const collection = select(t('Collection','コレクション'),c.collections.map(g => [g.id,g.name]))
    const membership = (add:boolean) => apply({op:'membership',documents:[...ids],collection:collection.value,add})
    return c.collections.length ? [collection,button(t('Add to collection','追加'),() => membership(true)),
      button(t('Remove from collection','外す'),() => membership(false))] : []
  }
  const status = select(t('Review status','学習状態'),states)
  const tag = select(t('Tag','タグ'),[...c.tags.values()].filter(t => !t.archived).map(t => [t.id,t.name]))
  return [status,button(t('Set status','状態を変更'),() => apply({op:'review',ids:[...ids],
    status:statuses[status.selectedIndex]})),tag,button(t('Retag','タグを変更'),() =>
    apply({op:'review',ids:[...ids],tag:tag.value}))]
}
