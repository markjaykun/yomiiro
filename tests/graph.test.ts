import { test, expect } from 'vitest'
import { validate, remove } from '../src/library/graph'
import { key, sample } from './sample'

test('invalid graphs cannot cross document boundaries or form cycles', () => {
  const rows = sample()
  expect(() => validate([...rows, rows[0]])).toThrow()
  expect(() => validate(rows.filter(r => r.type !== 'segment'))).toThrow()
  expect(() => validate(rows.map(r => r.type === 'collection' ? { ...r, parent: r.id } : r))).toThrow()
  expect(() => validate([...rows, { ...rows[0], id: key(15), identity: 'b'.repeat(64) },
    { ...rows[4], id: key(16), document: key(15) }])).toThrow()
})

test('cascade deletes only the requested ownership subtree', () => {
  const rows = sample()
  const missing = (n: number) => {
    const kept = remove(rows, key(n))
    return rows.flatMap((r, i) => kept.some(k => k.id === r.id) ? [] : [i + 1])
  }
  expect(missing(7)).toEqual([7])
  expect(missing(3)).toEqual([3, 4, 5])
  expect(missing(1)).toEqual([1, 3, 4, 5, 6, 7, 9])
  expect(missing(8)).toEqual([8, 9])
  expect(() => missing(2)).toThrow()
})
