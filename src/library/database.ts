import { validate } from './graph'
import type { Row } from './records'

export type Snapshot = { revision: string, rows: Row[] }
const name = 'yomiiro'
const empty = 'empty'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 2)
    let blocked = false
    request.onblocked = () => {
      blocked = true
      reject(Error('Close other Yomiiro tabs and retry'))
    }
    request.onerror = () => reject(Error('Database unavailable'))
    request.onupgradeneeded = ({ oldVersion }) => {
      const db = request.result
      const tx = request.transaction!
      if (oldVersion === 0) db.createObjectStore('rows', { keyPath: 'id' })
      const rows = tx.objectStore('rows')
      for (const index of ['type', 'identity', 'document', 'highlight', 'tag',
        'status', 'updated', 'collection']) rows.createIndex(index, index)
      db.createObjectStore('device')
      const meta = db.createObjectStore('meta')
      if (oldVersion === 1) {
        const legacy = rows.getAll()
        legacy.onsuccess = () => {
          try {
            validate(legacy.result)
            meta.put(crypto.randomUUID(), 'revision')
          } catch { tx.abort() }
        }
      }
    }
    request.onsuccess = () => {
      const db = request.result
      if (blocked) return db.close()
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}

// Only synchronous IndexedDB work is permitted between comparison and commit.
export async function transaction<T>(
  stores: string[], mode: IDBTransactionMode,
  start: (tx: IDBTransaction, finish: (value: T) => void) => void,
): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(stores, mode, { durability: 'strict' })
      let result: T
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(Error('Transaction aborted'))
      try { start(tx, value => { result = value }) }
      catch { tx.abort() }
    })
  } finally { db.close() }
}

export async function read(): Promise<Snapshot> {
  const data = await transaction<Snapshot>(['rows', 'meta'], 'readonly', (tx, finish) => {
    const rows = tx.objectStore('rows').getAll()
    const version = tx.objectStore('meta').get('revision')
    version.onsuccess = () => finish({ rows: rows.result, revision: version.result ?? empty })
  })
  return { ...data, rows: validate(data.rows) }
}

export async function replace(expected: string, input: Row[], operation: string = crypto.randomUUID(),
  resetDevice = false, checkDevice?:(store:IDBObjectStore) => void): Promise<string> {
  const rows = validate(input)
  return transaction(['rows', 'meta', 'device'], 'readwrite', (tx, finish) => {
    const meta = tx.objectStore('meta')
    const get = meta.get('revision')
    get.onsuccess = () => {
      if (get.result === operation) return finish(operation)
      if ((get.result ?? empty) !== expected) return tx.abort()
      const store = tx.objectStore('rows')
      try {
        checkDevice?.(tx.objectStore('device'))
        store.clear()
        for (const row of rows) store.add(row)
        const device = tx.objectStore('device')
        if (resetDevice) device.clear()
        else {
          const keep = new Set(rows.filter(row => row.type === 'document' && row.kind === 'pdf')
            .map(row => 'pdf.page.'+row.id))
          const keys = device.getAllKeys(IDBKeyRange.bound('pdf.page.','pdf.page.\uffff'))
          keys.onsuccess = () => {
            for (const key of keys.result) if (!keep.has(String(key))) device.delete(key)
          }
        }
        meta.put(operation, 'revision')
        finish(operation)
      } catch { tx.abort() }
    }
  })
}
