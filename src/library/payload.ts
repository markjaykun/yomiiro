import { limit, seal, unseal } from '../backup'
import { validate } from './graph'
import { requireValid, type Row } from './records'

export const maxFileBytes = limit + 41 + 16

export function serialize(rows: Row[]) {
  const payload = { version: 1, rows: validate(rows) }
  return JSON.stringify(payload)
}

export async function encrypt(rows: Row[], password: string) {
  const bytes = new TextEncoder().encode(serialize(rows))
  try { return await seal(bytes, password) }
  finally { bytes.fill(0) }
}

export function parsePayload(source: string): Row[] {
  // Reject deep input before allocating a nested parse tree. V1 has at
  // most five levels, including snapshot block and shortcut objects.
  let depth = 0
  let string = false
  for (let i = 0; i < source.length; i++) {
    const c = source[i]
    if (string && c === '\\') i++
    else if (c === '"') string = !string
    else if (!string && (c === '{' || c === '[')) requireValid(++depth <= 5)
    else if (!string && (c === '}' || c === ']')) depth--
  }
  const data = JSON.parse(source)
  requireValid(data?.version === 1)
  const rows = validate(data.rows)
  // Only canonical v1 bytes are portable. This also rejects duplicate JSON
  // keys, extra envelope fields and ambiguous number representations.
  requireValid(source === JSON.stringify({ version: 1, rows }))
  return rows
}

export async function decrypt(bytes: Uint8Array<ArrayBuffer>, password: string) {
  const plaintext = await unseal(bytes, password)
  try { return parsePayload(new TextDecoder('utf-8', { fatal: true }).decode(plaintext)) }
  finally { plaintext.fill(0) }
}
