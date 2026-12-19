import type { Span } from './edit'

// A rolling checksum is a scan filter only. Require a fresh SHA-256 proof
// of the quote and its immediate context before accepting any candidate.
export async function digest(value: string) {
  return hashBytes(new TextEncoder().encode(value))
}
async function hashBytes(bytes: Uint8Array<ArrayBuffer>) {
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('')
}
const base = 257
function checksum(text: string) {
  let sum = 0
  for (let i = 0; i < text.length; i++) sum = (Math.imul(sum, base) + text.charCodeAt(i)) >>> 0
  return sum
}
export function probeFor(span: Span) {
  return { pinned: span.hint?.startsWith('positions-v1:') ? span.start : undefined,
    length: span.quote.length, filter: checksum(span.quote),
    before: Math.min(span.prefix.length, 12), after: Math.min(span.suffix.length, 12) }
}
export function proof(nonce: string, span: Span) {
  return digest(JSON.stringify([nonce, span.prefix.slice(-12), span.quote, span.suffix.slice(0,12),
    span.hint?.startsWith('positions-v1:') ? [span.start,span.hint] : null]))
}
// Preserve the original 256 × 4096 UTF-16 offset space across capture and restore.
export const maxTextUnits = 1_048_576
export type Block = { text: string, offset: number }
export type Probe = ReturnType<typeof probeFor>

// Bound SHA work and reply size even on attacker-controlled repetitive pages.
// Never choose from a truncated list.
export const candidateLimit = 32
function* hits(blocks: Block[], {length,filter}: Probe) {
  let power = 1
  for (let i = 1; i < length; i++) power = Math.imul(power, base)
  for (const { text, offset } of blocks) {
    if (text.length < length) continue
    let sum = checksum(text.slice(0, length))
    for (let i = 0; i <= text.length - length; i++) {
      if (i) {
        const old = Math.imul(text.charCodeAt(i - 1), power)
        sum = (Math.imul(sum - old, base) + text.charCodeAt(i + length - 1)) >>> 0
      }
      if (sum === filter) yield { text, i, start: offset + i }
    }
  }
}

// Remember only a digest of matching positions when context cannot distinguish
// the selection. Include overlapping hits and never send saved context to a page.
export async function pinSelection(blocks: Block[], span: Span | null) {
  if (!span) return null
  const probe = probeFor(span)
  const needle = span.prefix.slice(-12) + span.quote + span.suffix.slice(0,12)
  let count = 0
  let matches = 0
  const last = blocks.at(-1)
  if (!last) return null
  // One bit per UTF-16 offset, at most 128 KiB for a complete scan.
  const positions = new Uint8Array(Math.ceil((last.offset + last.text.length) / 8))
  let used = 0
  for (const {text,i,start} of hits(blocks,probe)) {
    count++
    if (i < probe.before || !text.startsWith(needle,i-probe.before)) continue
    matches++
    positions[start >> 3]! |= 1 << (start & 7)
    used = (start >> 3) + 1
  }
  if (matches < 2 && count <= candidateLimit) return span
  const hint = 'positions-v1:' + await hashBytes(positions.subarray(0,used))
  return { ...span, hint }
}

export async function candidates(blocks: Block[], nonce: string, probe: Probe) {
  const { length, before, after, pinned } = probe
  const found: Span[] = []
  for (const { text, i, start } of hits(blocks,probe)) {
    if (pinned !== undefined && start !== pinned) continue
    if (found.length === candidateLimit) return null
    const end = i + length
    const span = { start, end:start+length, quote:text.slice(i,end),
      prefix:text.slice(Math.max(0,i-before),i), suffix:text.slice(end,end+after) }
    if (pinned !== undefined) {
      const checked = await pinSelection(blocks,span)
      return checked?.hint ? [{start,hash:await proof(nonce,checked)}] : []
    }
    found.push(span)
  }
  return Promise.all(found.map(async span => ({start:span.start, hash:await proof(nonce,span)})))
}
