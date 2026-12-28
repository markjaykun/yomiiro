import { remove, validate } from '../library/graph'
import { requireValid, type Row } from '../library/records'
import { digest } from '../reading/anchors'
import { meta, revised, type Of } from '../reading/edit'
import type { Entry } from './catalog'

// Bind to the selected occurrence without storing another copy of its text.
// Splitting or reconnecting a passage must not silently repurpose an answer.
export function sourceKey(entry:Entry) {
  return digest(JSON.stringify(entry.segments.map(s => [s.page,s.start,s.end,s.quote,s.hint])))
}

export type Draft = Pick<Of<'learning'>,'explanation'|'question'>
export function changeLearning(rows:Row[], highlight:string, source:string, draft?:Draft, id?:string) {
  const mark = rows.find(r => r.id === highlight)
  requireValid(mark?.type === 'highlight')
  const old = rows.find(r => r.id === id)
  requireValid(!id || (old?.type === 'learning' && old.highlight === highlight))
  if (!draft) {
    requireValid(old)
    return remove(rows,old.id)
  }
  requireValid(!old || (old.type === 'learning' && old.source === source))
  const {explanation,question} = draft
  const item = { ...old ? revised(old) : meta(), type:'learning', document:mark.document,
    highlight, source, explanation, question }
  return validate(old ? rows.map(r => r === old ? item : r) : [...rows,item])
}
