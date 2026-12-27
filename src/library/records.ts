import { z } from 'zod'

z.config({ jitless: true })
const id = z.uuid()
const short = z.string().max(512)
const text = z.string().max(128 * 1024)
const index = z.int().nonnegative()
const meta = { id, created: index, updated: index, revision: index }
const shortcut = short.optional()
const link = z.string().max(4096).refine((value) => {
  const url = URL.parse(value)
  return url && ['https:', 'http:'].includes(url.protocol) &&
    !url.username && !url.password && !url.search && !url.hash && url.href === value
})

const record = z.discriminatedUnion('type', [
  z.strictObject({ ...meta, type: z.literal('document'), identity: z.hash('sha256'),
    kind: z.enum(['web', 'chat', 'pdf', 'local']), title: short.optional(), link: link.optional() }),
  z.strictObject({ ...meta, type: z.literal('tag'), name: short.min(1),
    color: z.string().regex(/^#[a-fA-F0-9]{6}$/), description: text, instruction: text,
    order: index, archived: z.boolean(), shortcut }),
  z.strictObject({ ...meta, type: z.literal('highlight'), document: id, tag: id,
    status: z.enum(['unreviewed', 'reviewing', 'understood', 'archived']) }),
  z.strictObject({ ...meta, type: z.literal('segment'), highlight: id, ordinal: index,
    quote: text.min(1), prefix: z.string().max(4096), suffix: z.string().max(4096),
    start: index, end: index, version: z.literal(1), detached: z.boolean(),
    page: z.int().positive().optional(), hint: short.optional(), wholeRun: z.boolean().optional() }),
  z.strictObject({ ...meta, type: z.literal('learning'), document: id, highlight: id,
    source: z.hash('sha256'), explanation: text.trim().min(1), question: z.string().max(8192).trim() }),
  z.strictObject({ ...meta, type: z.literal('note'), document: id,
    highlight: id.optional(), text }),
  z.strictObject({ ...meta, type: z.literal('snapshot'), document: id,
    complete: z.boolean(), blocks: z.array(z.strictObject({
      kind: z.enum(['heading', 'paragraph', 'code', 'cell']), text, columnLabel: index.optional(), rowLabel: index.optional(),
    })).max(20000) }),
  z.strictObject({ ...meta, type: z.literal('collection'), name: short.min(1),
    parent: id.optional() }),
  z.strictObject({ ...meta, type: z.literal('membership'), collection: id, document: id }),
  z.strictObject({ ...meta, type: z.literal('prompt'), name: short.min(1), instruction: text }),
  z.strictObject({ ...meta, type: z.literal('preferences'), language: z.enum(['en', 'ja']),
    responseLanguage: short, guidance: text, theme: z.enum(['system', 'light', 'dark']),
    shortcuts: z.array(z.strictObject({ action: short, key: short })).max(256) }),
])

export type Row = z.infer<typeof record>

export function requireValid(ok: unknown): asserts ok {
  if (!ok) throw Error('Invalid library')
}

export function parseRow(value: unknown): Row {
  const parsed = record.safeParse(value)
  requireValid(parsed.success)
  const row = parsed.data
  requireValid(row.updated >= row.created)
  if (row.type === 'segment') {
    requireValid(row.end > row.start && row.end - row.start === row.quote.length)
    requireValid(Array.from(row.prefix + row.suffix).length <= 2048)
  }
  if (row.type === 'document' && ['local', 'pdf'].includes(row.kind)) {
    requireValid(!row.link)
  }
  return row
}
