import { remove, validate } from '../library/graph'
import { requireValid, type Row } from '../library/records'

export type Of<T extends Row['type']> = Extract<Row, { type: T }>
export type Span = Pick<Of<'segment'>, 'start' | 'end' | 'quote' | 'prefix' | 'suffix' | 'wholeRun' | 'hint'>
export const meta = () => ({ id: crypto.randomUUID() as string, created: Date.now(), updated: Date.now(), revision: 0 })
export function revised<T extends Row>(row: T): T {
  return { ...row, updated: Math.max(row.updated, Date.now()), revision: row.revision + 1 }
}

export function mark(rows: Row[], document: string, tag: string, selection: Span,
  live: Map<string, Span>, reconnect?: string, convert = false) {
  requireValid(rows.some(r => r.type === 'tag' && r.id === tag && !r.archived))
  const marks = rows.filter((r): r is Of<'highlight'> => r.type === 'highlight' && r.document === document)
  const segments = rows.filter((r): r is Of<'segment'> => r.type === 'segment')
  const target = marks.find(r => r.id === reconnect)
  requireValid(!reconnect || target)
  let next = [...rows]
  const displaced: string[] = []
  for (const owner of marks) {
    const parts = segments.filter(r => r.highlight === owner.id).sort((a,b) => a.ordinal - b.ordinal)
    if (owner === target) {
      next = next.filter(r => r.type !== 'segment' || r.highlight !== owner.id)
      continue
    }
    const remaining: Of<'segment'>[] = []
    let changed = false
    for (const part of parts) {
      const span = live.get(part.id)
      if (!span || span.start >= selection.end || span.end <= selection.start) {
        remaining.push(part)
        continue
      }
      requireValid(span.quote === part.quote)
      changed = true
      const left = Math.max(0, selection.start - span.start)
      const right = Math.min(span.quote.length, selection.end - span.start)
      if (left) remaining.push({ ...revised(part), ...span, end: selection.start,
        quote: span.quote.slice(0, left), suffix: '', wholeRun:false, hint:undefined })
      if (right < span.quote.length) remaining.push({ ...revised(part), ...span,
        ...meta(), start: selection.end, quote: span.quote.slice(right), prefix: '', wholeRun:false, hint:undefined })
    }
    if (!changed) continue
    if (!remaining.length) {
      // A replacement must never silently erase a saved explanation.
      requireValid(!next.some(r => r.type === 'learning' && r.highlight === owner.id))
      const notes = next.filter((r): r is Of<'note'> => r.type === 'note' && r.highlight === owner.id)
      if (notes.length) displaced.push(owner.id)
      if (convert) next = next.map(r => r.type === 'note' && r.highlight === owner.id
        ? { ...revised(r), highlight: undefined } : r)
      next = remove(next, owner.id)
    } else {
      next = next.filter(r => r.type !== 'segment' || r.highlight !== owner.id)
      next.push(...remaining.map((r, ordinal) => ({ ...r, ordinal })))
    }
  }
  const id = target?.id ?? meta().id
  if (!target) next.push({ ...meta(), id, type: 'highlight', document, tag, status: 'unreviewed' })
  next.push({ ...meta(), type: 'segment', highlight: id, ordinal: 0, version: 1,
    detached: false, ...selection })
  return { rows: validate(next), displaced }
}
