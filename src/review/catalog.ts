import type { Row } from '../library/records'
import type { Of } from '../reading/edit'

export type Filter = {
  learning?: string, query?: string, document?: string, site?: string, tag?: string, status?: string, kind?: string,
  from?: number, until?: number, collections?: string[], oldest?: boolean
}
const fold = (s:string) => s.normalize('NFKC').toLowerCase()
export function group<T>(items:T[], key:(item:T) => string) {
  const result = new Map<string,T[]>()
  for (const item of items) {
    const id = key(item)
    if (!result.has(id)) result.set(id,[])
    result.get(id)!.push(item)
  }
  return result
}

export function catalog(rows:Row[], detached = new Set<string>()) {
  const of = <T extends Row['type']>(type:T) => rows.filter((r): r is Of<T> => r.type === type)
  const documents = of('document')
  const docs = new Map(documents.map(d => [d.id,d]))
  const tags = new Map(of('tag').map(t => [t.id,t]))
  const collections = of('collection')
  const parents = new Map(collections.map(c => [c.id,c.parent]))
  const memberships = group(of('membership'),m => m.document)
  const parts = group(of('segment').sort((a,b) => a.ordinal-b.ordinal),p => p.highlight)
  const notes = group(of('note'),n => n.highlight ?? n.document)
  const answers = group(of('learning').sort((a,b) => b.updated-a.updated),a => a.highlight)
  const snapshots = group(of('snapshot').sort((a,b) => b.updated-a.updated),s => s.document)
  const activity = new Map(documents.map(d => [d.id,d.updated]))
  for (const r of rows) if ('document' in r)
    activity.set(r.document,Math.max(r.updated,activity.get(r.document)!))
  documents.sort((a,b) => activity.get(b.id)!-activity.get(a.id)!)
  const entries = of('highlight').map(mark => {
    const segments = parts.get(mark.id)!
    const annotations = notes.get(mark.id) ?? []
    const learning = answers.get(mark.id) ?? []
    const source = docs.get(mark.document)!
    const tag = tags.get(mark.tag)!
    const text = fold([source.title,tag.name,...segments.map(s => s.quote),...annotations.map(n => n.text),
      ...learning.flatMap(a => [a.explanation,a.question])].join('\n'))
    let updated = mark.updated
    for (const part of [...segments,...annotations,...learning]) updated = Math.max(updated,part.updated)
    return { mark, source, tag, text, segments, annotations, learning, updated,
      missing: segments.some(s => s.detached || detached.has(s.id)) }
  })
  function inCollection(document:string, selected:Set<string>) {
    return !selected.size || memberships.get(document)?.some(m => {
      let id:string|undefined = m.collection
      while (id) {
        if (selected.has(id)) return true
        id = parents.get(id)
      }
      return false
    })
  }
  function search(filter:Filter = {}, scope:Pick<Filter,'document'|'status'> = {}) {
    const selected = new Set(filter.collections)
    const query = fold(filter.query?.trim() ?? '')
    const matches = (doc:Of<'document'>) => (!scope.document || doc.id === scope.document) &&
      (!filter.document || doc.id === filter.document) && (!filter.kind || doc.kind === filter.kind) &&
      (!filter.site || (doc.link && new URL(doc.link).host === filter.site)) && inCollection(doc.id,selected)
    const dated = (date:number) => date >= (filter.from ?? 0) && date < (filter.until ?? Infinity)
    const status = (f:string|undefined, mark:Of<'highlight'>, missing:boolean) => !f ||
      (f === 'detached' ? missing : f === 'queue' ? queued(mark) : mark.status === f)
    const results = entries.filter(({source,mark,text,missing,learning}) => matches(source) && dated(mark.created) &&
      (!filter.learning || (filter.learning === 'open' ? learning.some(a => a.question) : learning.length > 0)) &&
      (!filter.tag || mark.tag === filter.tag) && text.includes(query) &&
      status(filter.status,mark,missing) && status(scope.status,mark,missing))
      .sort((a,b) => (a.updated-b.updated)*(filter.oldest ? 1 : -1))
    const found = new Set(results.map(r => r.source.id))
    const documentNotes = filter.learning ? [] : of('note').filter(n => !n.highlight && matches(docs.get(n.document)!) &&
      dated(n.created) && (!filter.tag && !filter.status && !scope.status || found.has(n.document)) &&
      (!query || fold(n.text).includes(query) || found.has(n.document)))
    const visible = new Set([...found,...documentNotes.map(n => n.document)])
    const sources = documents.filter(d => visible.has(d.id) || (!filter.learning && !filter.tag && !filter.status && !scope.status &&
      matches(d) && dated(d.created) && fold(d.title ?? '').includes(query)))
    return { results, documentNotes, sources }
  }
  return { of, documents, tags, collections, memberships, snapshots, entries, search }
}
export type Catalog = ReturnType<typeof catalog>
export type Entry = Catalog['entries'][number]
export const queued = ({status}:Of<'highlight'>) => status === 'reviewing' || status === 'unreviewed'
