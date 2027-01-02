import { z } from 'zod'
import { validate } from '../library/graph'
import { meta } from '../reading/edit'
import { requireValid, type Row } from '../library/records'
import type { Catalog } from './catalog'
import { sourceKey } from './learning'

export const batchLimit = 100
const ref = z.string().regex(/^H[0-9]{3}$/)
export const session = z.strictObject({
  id:z.uuid(),
  items:z.array(z.strictObject({ref,id:z.uuid(),document:z.hash('sha256'),source:z.hash('sha256')})).min(1).max(batchLimit),
})
export type Batch = z.infer<typeof session>
const result = z.strictObject({
  schemaVersion:z.literal(1), sessionRef:z.uuid(),
  results:z.array(z.strictObject({
    sourceRef:ref, explanation:z.string().trim().min(1).max(131072),
    remainingQuestion:z.string().trim().max(8192).optional(),
  })).min(1).max(batchLimit),
})
type Response = z.infer<typeof result>

export async function prepareBatch(c:Catalog, ids:Set<string>):Promise<Batch> {
  const entries = c.entries.filter(e => ids.has(e.mark.id))
  requireValid(entries.length === ids.size && ids.size > 0 && ids.size <= batchLimit)
  return {id:crypto.randomUUID(),items:await Promise.all(entries.map(async (e,i) =>
    ({ref:'H'+String(i+1).padStart(3,'0'),id:e.mark.id,document:e.source.identity,source:await sourceKey(e)})))}
}
export function parseResponse(text:string):Response {
  requireValid(text.length <= 1_048_576)
  // Unwrap only one complete Markdown block. Never guess where an answer starts.
  const trimmed = text.trim()
  const fence = /^(\x60{3}|~~~)(?:json)?[ \t]*\r?\n/i.exec(trimmed)
  if (fence) requireValid(trimmed.endsWith('\n'+fence[1]))
  const value = JSON.parse(fence ? trimmed.slice(fence[0].length,-3) : trimmed)
  // Reject excessive arrays before constructing per-item validation errors.
  requireValid(Array.isArray(value?.results) && value.results.length <= batchLimit)
  const parsed = result.parse(value)
  requireValid(new Set(parsed.results.map(r => r.sourceRef)).size === parsed.results.length)
  return parsed
}
export async function matchResponse(c:Catalog,batches:Batch[],response:Response) {
  const batch = batches.find(b => b.id === response.sessionRef)
  requireValid(batch)
  const map = new Map(batch.items.map(item => [item.ref,item]))
  const entries = new Map(c.entries.map(e => [e.mark.id,e]))
  return Promise.all(response.results.map(async item => {
    const saved = map.get(item.sourceRef)
    requireValid(saved)
    const entry = entries.get(saved.id)
    const available = entry?.source.identity === saved.document && !entry.missing && await sourceKey(entry) === saved.source
    const draft = {explanation:item.explanation,question:item.remainingQuestion ?? ''}
    const duplicate = available && entry!.learning.some(a => a.source === saved.source &&
      a.explanation === draft.explanation && a.question === draft.question)
    return {ref:item.sourceRef,id:saved.id,source:saved.source,entry:available ? entry : undefined,draft,available,duplicate}
  }))
}
export type Matched = Awaited<ReturnType<typeof matchResponse>>[number]
export function applyResponse(rows:Row[], matches:Matched[]) {
  // Called through revision-checked, atomic library commit after preview/approval.
  requireValid(matches.length > 0 && matches.length <= batchLimit)
  const records = new Map(rows.map(row => [row.id,row]))
  const additions = matches.map(({available,duplicate,entry,id,source,draft}) => {
    // Only accept the immutable snapshot used to display these quotes.
    requireValid(available && !duplicate && entry && records.get(id) === entry.mark &&
      records.get(entry.source.id) === entry.source &&
      entry.segments.every(part => records.get(part.id) === part))
    return {...meta(),type:'learning',document:entry.source.id,highlight:id,source,...draft}
  })
  // Check uniqueness and graph limits once for the whole batch.
  return validate([...rows,...additions])
}
