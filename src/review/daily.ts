import type { Snapshot } from '../library/database'
import type { Of } from '../reading/edit'
import { queued, type Entry } from './catalog'
import { organize } from './organize'

const limit = 5
export const eligible = (entries:Entry[]) => entries.filter(e => !e.missing && queued(e.mark))
export function startReview(entries:Entry[]) {
  const ids = eligible(entries).sort((a,b) => Number(b.mark.status === 'reviewing') - Number(a.mark.status === 'reviewing') ||
    a.mark.created - b.mark.created || (a.mark.id > b.mark.id ? 1 : a.mark.id < b.mark.id ? -1 : 0))
    .slice(0,limit).map(e => e.mark.id)
  return { ids,index:0,reviewed:0,skipped:0 }
}

export function reviewItem(rows:Snapshot['rows'],id:string,detached:Set<string>) {
  const mark = rows.find((r): r is Of<'highlight'> => r.type === 'highlight' && r.id === id)
  if (!mark || !queued(mark)) return
  const segments = rows.filter((r): r is Of<'segment'> => r.type === 'segment' && r.highlight === id)
    .sort((a,b) => a.ordinal - b.ordinal)
  if (!segments.length || segments.some(s => s.detached || detached.has(s.id))) return
  return {
    mark,segments,
    annotations:rows.filter((r): r is Of<'note'> => r.type === 'note' && r.highlight === id),
    tag:rows.find((r): r is Of<'tag'> => r.type === 'tag' && r.id === mark.tag)!,
    source:rows.find((r): r is Of<'document'> => r.type === 'document' && r.id === mark.document)!,
  }
}

export function outcome(snapshot:Snapshot,shown:string,mark:Of<'highlight'>,status:'understood'|'reviewing') {
  if (snapshot.revision !== shown) throw Error('Stale review item')
  if (mark.status !== status) return organize(snapshot.rows,{op:'review',ids:[mark.id],status})
}
