import { meta, revised, type Of } from '../reading/edit'
import { remove, validate } from '../library/graph'
import { requireValid, type Row } from '../library/records'

export type Edit =
  | { op:'collection', id?:string, parent?:string, name:string }
  | { op:'membership', documents:string[], collection:string, add:boolean }
  | { op:'review', ids:string[], status?:Of<'highlight'>['status'], tag?:string }
  | { op:'prompt', id?:string, name:string, instruction:string }
  | { op:'settings', language:'en'|'ja', responseLanguage:string, guidance:string }
  | { op:'remove', id:string }
  | { op:'unlink', id:string }

export function organize(rows:Row[], cmd:Edit) {
  const next = [...rows]
  switch (cmd.op) {
    case 'collection':
    case 'prompt': {
      const current = rows.find(r => r.id === cmd.id)
      requireValid(cmd.name.trim() && (!cmd.id || current?.type === cmd.op))
      const base = current ? revised(current) : meta()
      const item = cmd.op === 'collection'
        ? { ...base,type:cmd.op,name:cmd.name.trim(),parent:cmd.parent }
        : { ...base,type:cmd.op,name:cmd.name.trim(),instruction:cmd.instruction }
      if (current) next.splice(rows.indexOf(current),1,item)
      else next.push(item)
      break
    }
    case 'settings': {
      const old = rows.find(r => r.type === 'preferences')
      const { op,...values } = cmd
      if (old) next.splice(rows.indexOf(old),1,{ ...revised(old),...values })
      else next.push({ ...meta(),type:'preferences',...values,theme:'system',shortcuts:[] })
      break
    }
    case 'membership': {
      const docs = new Set(cmd.documents)
      requireValid(docs.size && rows.some(r => r.type === 'collection' && r.id === cmd.collection))
      const matches = (r:Row) => r.type === 'membership' && r.collection === cmd.collection && docs.has(r.document)
      if (!cmd.add) return validate(rows.filter(r => !matches(r)))
      for (const r of rows) if (matches(r) && r.type === 'membership') docs.delete(r.document)
      for (const document of docs) next.push({ ...meta(),type:'membership',collection:cmd.collection,document })
      break
    }
    case 'review': {
      const ids = new Set(cmd.ids)
      requireValid(ids.size && (cmd.status || cmd.tag))
      if (cmd.tag) requireValid(rows.some(t => t.type === 'tag' && !t.archived && t.id === cmd.tag))
      const edited = rows.map(r => r.type === 'highlight' && ids.delete(r.id)
        ? { ...revised(r),tag:cmd.tag ?? r.tag,status:cmd.status ?? r.status } : r)
      requireValid(!ids.size)
      return validate(edited)
    }
    case 'remove': return remove(rows,cmd.id)
    case 'unlink': return validate(rows.map(r => r.id === cmd.id && r.type === 'document'
      ? { ...revised(r),title:undefined,link:undefined } : r))
  }
  return validate(next)
}
