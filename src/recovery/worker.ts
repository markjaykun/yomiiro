import { read, replace, type Snapshot } from '../library/database'
import { remove } from '../library/graph'
import { merge, preview, type Choice } from '../library/merge'
import { limit } from '../backup'
import { decrypt, encrypt, maxFileBytes, serialize } from '../library/payload'
import { requireValid, type Row } from '../library/records'

// The page owns a dedicated worker. No runtime message can call this API.
type Request =
  | { op: 'list' }
  | { op: 'backup', password: string }
  | { op: 'inspect', password: string, file: File }
  | { op: 'apply', choice?: Choice, origin?: string }
  | { op: 'delete', revision: string, id: string, origin?: string }
  | { op: 'clear', revision: string, origin?: string }

let staged: { current: Snapshot, incoming: Row[], expires: number } | undefined
const changes = new BroadcastChannel('library-revision')
changes.onmessage = () => { staged = undefined }

function summary(row: Row) {
  const title = 'title' in row ? row.title : 'name' in row ? row.name : undefined
  return { id: row.id, type: row.type, title }
}

async function run(command: Request) {
  const pending = staged
  staged = undefined
  if (command.op === 'apply') {
    requireValid(pending && Date.now() < pending.expires)
    const { current, incoming } = pending
    const rows = await merge(current.rows, incoming, command.choice)
    // Two individually valid backups may exceed the portable size together.
    requireValid(new TextEncoder().encode(serialize(rows)).length <= limit)
    const latest = await read()
    requireValid(latest.revision === current.revision)
    if (JSON.stringify(current.rows) === JSON.stringify(rows)) return { result: 'unchanged' }
    await replace(current.revision, rows)
    changes.postMessage(command.origin ?? 'changed')
    return { result: 'restored' }
  }
  const current = await read()
  switch (command.op) {
    case 'list': return { result: 'list', revision: current.revision, rows: current.rows.map(summary) }
    case 'backup': {
      const bytes = await encrypt(current.rows, command.password)
      requireValid((await read()).revision === current.revision)
      return { result: 'backup', bytes }
    }
    case 'inspect': {
      requireValid(command.file.size <= maxFileBytes)
      const input = new Uint8Array(await command.file.arrayBuffer())
      const incoming = await decrypt(input, command.password)
      const { additions, conflicts, skipped } = preview(current.rows, incoming)
      staged = { current, incoming, expires: Date.now() + 300_000 }
      return { result: 'preview', additions: additions.length, skipped,
        conflicts: conflicts.map(summary), total: incoming.length }
    }
    case 'delete':
    case 'clear': {
      requireValid(command.revision === current.revision)
      const clear = command.op === 'clear'
      const rows = clear ? [] : remove(current.rows, command.id)
      await replace(current.revision, rows, crypto.randomUUID(), clear)
      changes.postMessage(command.origin ?? 'changed')
      return { result: 'deleted' }
    }
  }
}

let busy = false
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  if (busy) return
  busy = true
  try {
    const result = await run(data)
    if ('bytes' in result && result.bytes) self.postMessage(result, { transfer: [result.bytes.buffer] })
    else self.postMessage(result)
  } catch {
    staged = undefined
    self.postMessage({ result: 'error' })
  } finally { busy = false }
}
