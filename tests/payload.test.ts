import { test, expect } from 'vitest'
import { encrypt, decrypt, serialize, parsePayload, maxFileBytes } from '../src/library/payload'
import { sample } from './sample'

test('only canonical, authenticated library records survive a backup', async () => {
  const rows = sample()
  const bytes = await encrypt(rows, '読み色 🔑')
  expect(new TextDecoder().decode(bytes)).not.toContain('Private canary')
  expect(await decrypt(bytes, '読み色 🔑')).toEqual(rows)
  await expect(decrypt(bytes, 'wrong')).rejects.toThrow()
  await expect(decrypt(new Uint8Array(maxFileBytes + 1), 'a')).rejects.toThrow()
})

test('reject shadowed keys, excessive depth, extra state and future versions', () => {
  const source = serialize(sample())
  for (const invalid of [
    '{"version":2,' + source.slice(1),
    source.replace('"version":1', '"version":9'),
    '{"__proto__":{},' + source.slice(1),
    '{"grants":[],' + source.slice(1),
    '['.repeat(10_000) + ']'.repeat(10_000),
  ]) expect(() => parsePayload(invalid)).toThrow()
})
