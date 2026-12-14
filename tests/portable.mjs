import { build } from 'vite'
import { createHash, createCipheriv, pbkdf2Sync } from 'node:crypto'
import assert from 'node:assert/strict'

const [bundle] = await build({
  configFile: false, logLevel: 'error',
  build: { write: false, lib: { entry: 'tests/sample.ts', formats: ['es'] } },
})
export const { sample, key } = await import('data:text/javascript;base64,' +
  Buffer.from(bundle.output[0].code).toString('base64'))

export const password = 'Synthetic 読み色 🔑'
const digest = data => createHash('sha256').update(data).digest('hex')

// Independent implementation for synthetic test vectors only. Reconstruct a
// peer's exact download from its public salt/IV, then verify its entire digest.
export function fixture(vector, rows = sample()) {
  assert.match(vector, /^[a-f0-9]{56}(:[a-f0-9]{64})?$/)
  const [random, expected] = vector.split(':')
  const body = Buffer.from(JSON.stringify({ version: 1, rows }))
  const header = Buffer.from('594d520101000927c0' + random + '00000000', 'hex')
  header.writeUInt32BE(body.length, 37)
  const derived = pbkdf2Sync(password, header.subarray(9, 25), 600000, 32, 'sha256')
  const cipher = createCipheriv('aes-256-gcm', derived, header.subarray(25, 37))
  cipher.setAAD(header)
  const bytes = Buffer.concat([header, cipher.update(body), cipher.final(), cipher.getAuthTag()])
  if (expected) assert.equal(digest(bytes), expected)
  return bytes
}

export function verifyDownload(bytes) {
  const vector = bytes.subarray(9, 37).toString('hex') + ':' + digest(bytes)
  assert.ok(fixture(vector).equals(bytes))
  console.log('Synthetic vector', process.platform, vector)
}
