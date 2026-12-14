import { expect, test } from 'vitest'
import { parseRow } from '../src/library/records'

const document = {
  type: 'document', kind: 'web', id: crypto.randomUUID(), identity: 'a'.repeat(64),
  created: 1, updated: 2, revision: 0, title: '読み色',
}

test('portable records reject device state and unsafe reopen targets', () => {
  expect(parseRow(document)).toEqual(document)
  for (const link of ['file:///private', 'javascript:alert(1)', 'https://u:p@test.invalid/',
    'https://test.invalid/?token', 'https://test.invalid/#id']) {
    expect(() => parseRow({ ...document, link })).toThrow()
  }
  for (const extra of [{ grant: true }, { permissions: [] }, { updated: 0 }, { id: '__proto__' }]) {
    expect(() => parseRow({ ...document, ...extra })).toThrow()
  }
})
