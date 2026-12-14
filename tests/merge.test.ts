import { expect, test } from 'vitest'
import { merge, preview } from '../src/library/merge'
import { validate } from '../src/library/graph'
import { key, sample } from './sample'

test('reimport and conflict resolution are explicit and repeatable', async () => {
  const rows = sample()
  expect(preview(rows, rows)).toEqual({ additions: [], conflicts: [], skipped: 11 })
  const edit = validate(rows.map(r => r.id === key(5) ? { ...r, text: 'changed' } : r))
  await expect(merge(rows, edit)).rejects.toThrow()
  expect(await merge(rows, edit, 'keep')).toEqual(rows)
  expect(await merge(rows, edit, 'replace')).toEqual(edit)
  const copy = await merge(rows, edit, 'copy')
  expect(copy).toHaveLength(21)
  expect(await merge(copy, edit, 'copy')).toEqual(copy)
  const note = copy.find(r => r.type === 'note' && r.text === 'changed')
  expect(note?.type === 'note' && note.highlight !== key(3) && note.document !== key(1)).toBe(true)
})

test('same document identity with another ID requires a decision and remaps links', async () => {
  const rows = sample()
  const local = validate([{ ...rows[0], id: key(77) }])
  expect(preview(local, rows).conflicts).toHaveLength(1)
  const merged = await merge(local, rows, 'keep')
  expect(merged).toHaveLength(11)
  expect(merged.filter(r => 'document' in r && r.document === key(77))).toHaveLength(5)
})

test('a colliding ID cannot redirect existing annotations to another source', async () => {
  const rows = sample()
  const redirected = validate(rows.map(r => r.type === 'document'
    ? { ...r, identity: 'f'.repeat(64) } : r))
  await expect(merge(rows, redirected, 'replace')).rejects.toThrow()
})
