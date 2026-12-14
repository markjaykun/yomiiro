import { test, expect } from 'vitest'
import { sample, key } from './sample'
import { mark, type Of } from '../src/reading/edit'

const text = '0123456789abcdefghijklmnopqrstuvwxyz'
const span = (start: number, end: number) => ({ start, end, quote: text.slice(start,end), prefix: '', suffix: '' })
const initial = (): ReturnType<typeof sample> => sample().map(r => r.type === 'segment' ? { ...r, ...span(0,36), wholeRun:true } : r)
function apply(rows: ReturnType<typeof sample>, start: number, end: number) {
  const parts = rows.filter((r): r is Of<'segment'> => r.type === 'segment')
  return mark(rows, key(1), key(2), span(start,end), new Map(parts.map(r => [r.id, r])), undefined, true)
}

test('splitting preserves one note and status, complete displacement converts the note', () => {
  const before = initial()
  const { rows } = apply(before, 3, 7)
  expect(rows.filter(r => r.type === 'segment' && r.highlight === key(3))).toMatchObject([
    { quote: '012', ordinal: 0, wholeRun:false }, { quote: text.slice(7), ordinal: 1, wholeRun:false },
  ])
  expect(rows.find(r => r.id === key(3))).toMatchObject({ status: 'reviewing' })
  expect(rows.filter(r => r.type === 'note' && r.highlight === key(3))).toHaveLength(1)
  const all = apply(rows, 0,36)
  expect(all.displaced).toEqual([key(3)])
  expect(all.rows.find(r => r.id === key(5))).toMatchObject({ highlight: undefined })
  expect(before).toEqual(initial())
})

test('repeated overlaps partition the original range without duplicate ownership', () => {
  let rows = initial()
  for (let i = 0; i < 100; i++) {
    const start = i * 17 % 35
    rows = apply(rows, start, Math.min(36, start + 1 + i % 9)).rows
    const parts = rows.filter((r): r is Of<'segment'> => r.type === 'segment').sort((a,b) => a.start-b.start)
    expect(parts.map(p => p.quote).join('')).toBe(text)
    expect(rows.filter(r => r.type === 'note')).toHaveLength(2)
  }
})
