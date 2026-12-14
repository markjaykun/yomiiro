import { validate } from './graph'
import { requireValid, type Row } from './records'

function naturalKey(row: Row) {
  switch (row.type) {
    case 'document': return 'document:' + row.identity
    case 'preferences': return 'preferences'
    case 'membership': return row.collection + ':' + row.document
    case 'segment': return row.highlight + ':' + row.ordinal
    case 'tag': return row.shortcut && 'shortcut:' + row.shortcut
  }
}

function remap(row: Row, ids: Map<string, string>): Row {
  const result = { ...row }
  for (const field of ['id', 'document', 'tag', 'highlight', 'parent', 'collection'] as const) {
    if (field in result) {
      const fields = result as Record<string, unknown>
      const id = fields[field]
      if (typeof id === 'string') fields[field] = ids.get(id) ?? id
    }
  }
  return result
}

export function preview(local: Row[], incoming: Row[]) {
  const byId = new Map(local.map(r => [r.id, r]))
  const byKey = new Map(local.map(r => [naturalKey(r), r]))
  const mapping = new Map<string, string>()
  const conflicts: Row[] = []
  const additions: Row[] = []
  let skipped = 0
  // Map document identities before memberships, notes and highlights.
  for (const row of incoming) {
    const key = naturalKey(row)
    const same = key && byKey.get(key)
    if (same && row.type !== 'membership') mapping.set(row.id, same.id)
  }
  for (const row of incoming) {
    let next = remap(row, mapping)
    const key = naturalKey(next)
    const same = key && byKey.get(key)
    if (same && row.type === 'membership') next = { ...next, id: same.id }
    requireValid(!byId.has(row.id) || row.id === next.id)
    const old = byId.get(next.id)
    if (!old) additions.push(next)
    else {
      requireValid(old.type === row.type)
      // A conflicting edit may change text, never the owner of existing data.
      for (const field of ['identity', 'document', 'highlight', 'collection'] as const) {
        const a = old as Record<string, unknown>
        const b = next as Record<string, unknown>
        requireValid(a[field] === b[field])
      }
      if (row.id === next.id && JSON.stringify(old) === JSON.stringify(next)) skipped++
      else conflicts.push(next)
    }
  }
  return { additions, conflicts, skipped }
}

export type Choice = 'keep' | 'replace' | 'copy'

async function hash(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')
}

// Fork the incoming graph together, so a copied note never lands on a local
// highlight. Derive stable copy IDs to make repeated imports idempotent.
async function fork(local: Row[], incoming: Row[]) {
  const seed = await hash(JSON.stringify(incoming))
  const ids = new Map<string, string>()
  const existing = new Map(local.map(r => [r.id, r]))
  const rows = [...local]
  for (const row of incoming) {
    const h = await hash(seed + row.id)
    ids.set(row.id, [h.slice(0, 8), h.slice(8, 12), '4' + h.slice(13, 16),
      '8' + h.slice(17, 20), h.slice(20, 32)].join('-'))
  }
  for (const row of incoming) {
    if (row.type === 'preferences' && local.some(r => r.type === 'preferences')) continue
    const copy = remap(row, ids)
    if (copy.type === 'document') copy.identity = await hash(seed + copy.identity)
    if (copy.type === 'segment') copy.detached = true
    if (copy.type === 'tag') delete copy.shortcut
    const old = existing.get(copy.id)
    if (old) requireValid(JSON.stringify(old) === JSON.stringify(copy))
    else rows.push(copy)
  }
  return validate(rows)
}

export async function merge(local: Row[], incoming: Row[], choice?: Choice) {
  const { additions, conflicts } = preview(local, incoming)
  if (conflicts.length) {
    requireValid(choice === 'keep' || choice === 'replace' || choice === 'copy')
    if (choice === 'copy') return fork(local, incoming)
  }
  const rows = new Map(local.map(r => [r.id, r]))
  for (const row of additions) rows.set(row.id, row)
  if (choice === 'replace') for (const row of conflicts) rows.set(row.id, row)
  return validate([...rows.values()])
}
