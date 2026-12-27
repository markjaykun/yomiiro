import { conversation } from './conversation'
import { z } from 'zod'
import { limit } from '../backup'
import { uiLocale } from '../copy'
import { read, replace } from '../library/database'
import { serialize } from '../library/payload'
import { requireValid, type Row } from '../library/records'
import { digest, maxTextUnits } from './anchors'
import { cleanLink } from '../review/export'
import { mark, meta, revised, type Of } from './edit'
import { change, defaults, edit, tags } from './library'
import type { Action, Task, View } from './protocol'
import { resolve } from './restore'

const id = z.uuid()
const selection = z.strictObject({
  start: z.int().min(0).max(maxTextUnits), end: z.int().positive().max(maxTextUnits),
  hint: z.string().regex(/^positions-v1:[a-f0-9]{64}$/).optional(),
  wholeRun: z.boolean(), quote: z.string().min(1).max(4096), prefix: z.string().max(128), suffix: z.string().max(128),
})
export const action = z.union([change,
  z.strictObject({ op: z.literal('capture'), tag: id, reconnect: id.optional(), confirmation: z.hash('sha256').optional() }),
  z.strictObject({ op: z.literal('jump'), id }),
  z.strictObject({ op: z.literal('undo') }),
  z.strictObject({ op: z.literal('source') }),
  z.strictObject({ op: z.literal('snapshot') }),
  z.strictObject({ op: z.literal('hide'), value: z.boolean() }),
])
export type Frame = {
  url: string, page?:number, embedded?:string, identity?: string, kind?: 'local' | 'pdf', binding: string, check: () => Promise<void>, ask: (task: Task) => Promise<unknown>
  documentBinding: string
}
let undo: { binding: string, revision: string, rows: Row[], expires: number } | undefined
let expiry: ReturnType<typeof setTimeout> | undefined
export function forget() { undo = undefined; clearTimeout(expiry) }
// Only unresolved segment IDs from the current worker lifetime. No visit log.
export const missing = new Set<string>()
export const updates = new BroadcastChannel('library-revision')

export async function session(frame: Frame, singleKey = false) {
  const snapshot = await read()
  const ja = uiLocale() === 'ja'
  const thread = conversation(frame.url)
  requireValid(thread !== null)
  const identity = frame.identity ?? await digest(thread ?? frame.url)
  const version = await digest(JSON.stringify([frame.binding,identity,snapshot.revision]))
  const existing = snapshot.rows.find(r => r.type === 'document' && r.identity === identity)
  const document = existing?.id ?? crypto.randomUUID()
  const rows = tags(snapshot.rows).length ? snapshot.rows : [...snapshot.rows,...defaults(ja)]
  const palette = tags(rows).filter(t => !t.archived)
  const owners = rows.filter((r): r is Of<'highlight'> => r.type === 'highlight' && r.document === document)
  const index = new Map(owners.map(r => [r.id,r.tag]))
  const parts = rows.filter((r): r is Of<'segment'> => r.type === 'segment' && index.has(r.highlight))
  const visible = parts.filter(p => p.page === frame.page)
  const onPage = new Set(visible.map(p => p.highlight))
  const live = await resolve(visible,frame.ask)
  const canUndo = () => undo?.binding === frame.binding && undo.revision === snapshot.revision && undo.expires > Date.now()
  await frame.check()

  async function render(): Promise<View> {
    const counts: Record<string,number> = {}
    for (const row of rows) if (row.type === 'highlight') counts[row.tag] = (counts[row.tag] ?? 0) + 1
    const colors = new Map(tags(rows).map(t => [t.id,t.color]))
    const marks = parts.flatMap(part => {
      const span = live.get(part.id)
      return span ? [{ start: span.start, end: span.end, color: colors.get(index.get(part.highlight)!)! }] : []
    })
    const painted = await frame.ask({ op: 'render', version, marks, singleKey, palette: palette.map(t => ({
      name: t.name, color: t.color, key: singleKey ? t.shortcut?.match(/^[0-9a-z]$/)?.[0] : undefined,
    })) })
    requireValid(painted)
    await frame.check()
    for (const part of visible) {
      if (live.has(part.id)) missing.delete(part.id)
      else missing.add(part.id)
    }
    const included = (id:string) => !frame.page || onPage.has(id)
    const learningCounts:Record<string,number> = {}
    for (const r of rows) if (r.type === 'learning' && r.document === document && included(r.highlight))
      learningCounts[r.highlight] = (learningCounts[r.highlight] ?? 0)+1
    return { learningCounts, revision:snapshot.revision, version, binding:await digest(JSON.stringify([frame.documentBinding,identity])), singleKey,
      hidden:typeof painted === 'object' && 'hidden' in painted && painted.hidden === true,
      embedded:frame.embedded, site: new URL(frame.url).host, undo: canUndo(), counts,
      rows: rows.filter(r => r.type === 'tag' || (r.type === 'segment' && index.has(r.highlight) && included(r.highlight)) ||
        (r.type === 'note' && r.document === document && (!r.highlight || included(r.highlight))) ||
        (r.type === 'highlight' && r.document === document && included(r.id))),
      live: Object.fromEntries([...live].map(([key,r]) => [key,r.start])), incomplete: live.size !== visible.length }
  }

  async function run(cmd: Action) {
    let next: Row[]
    if (cmd.op === 'jump') {
      const first = parts.find(p => p.highlight === cmd.id && p.ordinal === 0)
      const span = first && live.get(first.id)
      requireValid(span && await frame.ask({ op: 'jump', start: span.start, end: span.end }))
      return true
    }
    if (cmd.op === 'hide') return frame.ask(cmd)
    if (cmd.op === 'undo') {
      requireValid(undo && canUndo())
      next = undo.rows
    } else {
      if (!existing && ['capture','note','source','snapshot'].includes(cmd.op))
        rows.push({ ...meta(), type: 'document', id: document, identity, kind: frame.kind ?? (thread ? 'chat' : 'web') })
      if (cmd.op === 'source') {
        requireValid(!frame.kind && !frame.embedded)
        const title = z.string().max(512).parse(await frame.ask({ op:'title' }))
        next = rows.map(r => r.id === document && r.type === 'document'
          ? { ...revised(r), title,link:cleanLink(frame.url) } : r)
      } else if (cmd.op === 'snapshot') {
        const blocks = await frame.ask({ op:'snapshot' })
        requireValid(Array.isArray(blocks) && blocks.length && blocks.length <= 256)
        // A bounded visible DOM cannot establish that the source has finished loading.
        next = rows.filter(r => r.type !== 'snapshot' || r.document !== document)
        next.push({ ...meta(),type:'snapshot',document,blocks,complete:false })
      } else if (cmd.op === 'capture') {
        const span = selection.parse(await frame.ask({ op: 'selection' }))
        requireValid(span.end - span.start === span.quote.length && span.quote.trim())
        // A page can change its selection while the user reviews the prompt.
        const confirmation = await digest(JSON.stringify([version,cmd.tag,cmd.reconnect,span]))
        requireValid(!cmd.confirmation || cmd.confirmation === confirmation)
        const anchored = frame.page ? { ...span,page:frame.page } : span
        const result = mark(rows,document,cmd.tag,anchored,live,cmd.reconnect,!!cmd.confirmation)
        if (result.displaced.length && !cmd.confirmation) return { displaced: result.displaced.length, confirmation }
        if (cmd.reconnect) {
          const restored = await resolve(result.rows.filter((r): r is Of<'segment'> =>
            r.type === 'segment' && r.highlight === cmd.reconnect),frame.ask)
          requireValid(restored.size === 1)
        }
        requireValid(JSON.stringify(selection.parse(await frame.ask({ op: 'selection' }))) === JSON.stringify(span))
        next = result.rows
      } else next = edit(rows,document,cmd,ja)
    }
    requireValid(new TextEncoder().encode(serialize(next)).length <= limit)
    await frame.check()
    const revision = await replace(snapshot.revision,next)
    forget()
    if (!['delete','removeTag','undo'].includes(cmd.op)) {
      undo = { binding: frame.binding, revision, rows: snapshot.rows, expires: Date.now() + 60000 }
      expiry = setTimeout(forget,60000)
    }
    updates.postMessage('changed')
    return true
  }
  return { version, palette, render, run, identity }
}
