import { parseRow, requireValid, type Row } from './records'

export function validate(input: unknown): Row[] {
  requireValid(Array.isArray(input) && input.length <= 100_000)
  const rows = input.map(parseRow)
  const ids = new Map(rows.map(row => [row.id, row]))
  requireValid(rows.length === ids.size)
  const keys = new Set<string>()
  function unique(key: string) {
    requireValid(!keys.has(key))
    keys.add(key)
  }
  for (const row of rows) {
    if ('document' in row) requireValid(ids.get(row.document)?.type === 'document')
    switch (row.type) {
      case 'document': unique('document:' + row.identity); break
      case 'preferences': unique('preferences'); break
      case 'tag':
        if (row.shortcut) unique('shortcut:' + row.shortcut)
        break
      case 'highlight':
        requireValid(ids.get(row.tag)?.type === 'tag')
        break
      case 'segment':
        requireValid(ids.get(row.highlight)?.type === 'highlight')
        unique(row.highlight + ':' + row.ordinal)
        break
      case 'learning':
        unique(JSON.stringify([row.highlight,row.source,row.explanation,row.question]))
        // Like a passage note, an explanation must belong to the same document.
      case 'note':
        if (row.highlight) {
          const mark = ids.get(row.highlight)
          requireValid(mark?.type === 'highlight' && mark.document === row.document)
        }
        break
      case 'collection': {
        let parent = row.parent
        let depth = 0
        while (parent) {
          const group = ids.get(parent)
          requireValid(group?.type === 'collection' && ++depth <= 64)
          parent = group.parent
        }
        break
      }
      case 'membership':
        requireValid(ids.get(row.collection)?.type === 'collection')
        unique(row.collection + ':' + row.document)
    }
  }
  for (const row of rows) {
    if (row.type === 'highlight') requireValid(keys.has(row.id + ':0'))
  }
  return rows
}

// A collection never owns its documents. Removing a parent promotes children.
export function remove(rows: Row[], id: string) {
  const target = rows.find(row => row.id === id)
  requireValid(target && target.type !== 'segment')
  const gone = new Set([id])
  for (const row of rows) {
    if (('document' in row && row.document === id) ||
        (row.type === 'membership' && row.collection === id)) gone.add(row.id)
  }
  return validate(rows.filter(row => !gone.has(row.id) &&
    !('highlight' in row && row.highlight && gone.has(row.highlight)))
    .map(row => row.type === 'collection' && row.parent === id
      ? { ...row, parent: undefined, revision: row.revision + 1, updated: Date.now() }
      : row))
}
