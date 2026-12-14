import { expect, test } from 'vitest'
import { unseal } from '../src/backup'

// Generated independently with Go 1.24.2 crypto/pbkdf2 and cipher.NewGCM.
// Synthetic salt 00..0f and IV 10..1b are for this fixed test vector only.
// The entire 41-byte big-endian header is authenticated as additional data.
const hex =
  '594d520101000927c0' +
  '000102030405060708090a0b0c0d0e0f' +
  '101112131415161718191a1b' +
  '00000017' +
  '8d086b3cada357ce9bc80e0d760c2c0f73acb045faebc0' +
  '162b65451901bdd23eb8e2ca253a97a4'

test('read a Go-generated v1 envelope with UTF-8 password and text', async () => {
  const bytes = Uint8Array.from(hex.match(/../g)!, (pair) => parseInt(pair, 16))
  const expected = new TextEncoder().encode('読み色 📖\nline two')
  expect(await unseal(bytes, '文🔑字')).toEqual(expected)
})
