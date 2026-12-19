import { candidateLimit, maxTextUnits, probeFor, proof } from './anchors'
import type { Of, Span } from './edit'
import type { Task } from './protocol'
import { requireValid } from '../library/records'

export async function resolve(parts: Of<'segment'>[], ask: (task: Task) => Promise<unknown>) {
  const live = new Map<string,Span>()
  if (!parts.length || parts.length > 256) return live
  const nonce = crypto.randomUUID()
  const results = await ask({ op: 'locate', nonce, probes: parts.map(probeFor) })
  requireValid(Array.isArray(results) && results.length === parts.length)
  for (const [i,part] of parts.entries()) {
    const options: unknown = results[i]
    if (part.detached || !Array.isArray(options) || !options.length || options.length > candidateLimit) continue
    const expected = await proof(nonce,part)
    const matches = options.filter(option => option?.hash === expected)
    if (matches.length !== 1) continue
    const [result] = matches
    if (result.unavailable === true) continue
    if (!Number.isSafeInteger(result.start) || result.start < 0 || result.start + part.quote.length > maxTextUnits) continue
    if (part.hint?.startsWith('positions-v1:') && result.start !== part.start) continue
    const { quote, prefix, suffix } = part
    live.set(part.id, { quote, prefix, suffix, start: result.start, end: result.start + quote.length })
  }
  // A changed page or imported library may collapse two ranges onto one.
  const ranges = [...live.entries()]
  for (const [id, span] of ranges) {
    if (ranges.some(([other,r]) => other !== id && r.start < span.end && r.end > span.start)) live.delete(id)
  }
  return live
}
