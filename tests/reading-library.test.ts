import { expect, test } from 'vitest'
import { sample, key } from './sample'
import { change, defaults, edit, tags } from '../src/reading/library'

test('tag removal requires reassignment without changing status', () => {
  const rows = [...sample(), ...defaults(true)]
  const replacement = defaults(true)[0]!.id
  expect(() => edit(rows,key(1),{ op: 'removeTag', id: key(2) },true)).toThrow()
  const result = edit(rows,key(1),{ op: 'removeTag', id: key(2), replacement },true)
  expect(result.find(r => r.id === key(3))).toMatchObject({ status: 'reviewing', tag: replacement })
  expect(tags(result)).toHaveLength(6)
  expect(change.safeParse({ op: 'defaults', rows }).success).toBe(false)
})

test('private edits cannot target another document or change another field', () => {
  const rows = sample()
  expect(() => edit(rows,key(22),{ op: 'delete', id: key(3) },false)).toThrow()
  expect(() => edit(rows,key(22),{ op: 'note', highlight: key(3), text: 'x' },false)).toThrow()
  const result = edit(rows,key(1),{ op: 'status', ids: [key(3)], status: 'understood' },false)
  expect(result.find(r => r.id === key(3))).toMatchObject({ status: 'understood', tag: key(2) })
})
