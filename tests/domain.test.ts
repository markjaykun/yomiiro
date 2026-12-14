import { expect, test } from 'vitest'
import { current, locate, maxBlocks, probe } from '../src/match'
import { limit, seal, unseal } from '../src/backup'

const original = { tab: 3, frame: 0, document: 'one', route: '/a', epoch: 1 }

test('route, document, frame, tab and policy changes invalidate pending work', () => {
  expect(current(original, original, true)).toBe(true)
  expect(current(original, original, false)).toBe(false)
  for (const change of [
    { tab: 1 },
    { frame: 1 },
    { document: 'two' },
    { route: '/b' },
    { epoch: 3 },
  ]) {
    expect(current(original, { ...original, ...change }, true)).toBe(false)
  }
})

test('movement is safe only with one exact result in a complete scope', async () => {
  const block = '例 🟦\n  test'
  const [expected] = await probe('a', [block])
  const moved = await probe('a', ['different', block])
  expect(locate(expected!, moved, true)).toBe(1)
  expect(locate(expected!, moved, false)).toBeNull()
  expect(locate(expected!, [...moved, expected!], true)).toBeNull()
  expect(
    locate(expected!, await probe('a', [block.trimEnd() + '!']), true),
  ).toBeNull()
  expect(locate(expected!, await probe('b', [block]), true)).toBeNull()
})

test('reject excess work instead of silently truncating', async () => {
  expect(await probe('a', Array(maxBlocks + 1).fill('a'))).toEqual([])
  expect(await probe('a', ['a'.repeat(4097)])).toEqual([])
  await expect(seal(new Uint8Array(limit + 1), 'a')).rejects.toThrow()
})

const sample = new TextEncoder().encode('synthetic private canary 読み色')
const password = '文🔑字'

test('encrypted bytes are randomized and authenticated', async () => {
  await expect(seal(sample, '')).rejects.toThrow()
  const encrypted = await seal(sample, password)
  expect(encrypted).not.toEqual(await seal(sample, password))
  expect(new TextDecoder().decode(encrypted)).not.toContain('private canary')
  expect(await unseal(encrypted, password)).toEqual(sample)
  await expect(unseal(encrypted, 'wrong')).rejects.toThrow()
  for (const offset of [0, 3, 4, 5, 9, 25, 37, 41, encrypted.length - 1]) {
    const altered = encrypted.slice()
    altered[offset] = altered[offset]! ^ 1
    await expect(unseal(altered, password)).rejects.toThrow()
  }
  await expect(unseal(encrypted.slice(1), password)).rejects.toThrow()
  await expect(unseal(encrypted.slice(0, -1), password)).rejects.toThrow()
  await expect(
    unseal(new Uint8Array([...encrypted, 0]), password),
  ).rejects.toThrow()
})
