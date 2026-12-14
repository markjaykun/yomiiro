import { read, replace } from '../src/library/database'
import { sample } from './sample'

async function fails(task: Promise<unknown>) {
  try { await task } catch { return }
  throw Error('Expected rollback')
}

async function legacy(invalid: boolean) {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('yomiiro', 1)
    request.onupgradeneeded = () => {
      const rows = request.result.createObjectStore('rows', { keyPath: 'id' })
      for (const row of sample()) rows.add(row)
      if (invalid) rows.add({ id: 'broken' })
    }
    request.onsuccess = () => { request.result.close(); resolve() }
    request.onerror = () => reject(request.error)
  })
}

async function check() {
  await legacy(true)
  await fails(read())
  // Opening the old version proves the failed migration did not advance it.
  await new Promise<void>((resolve, reject) => {
    const db = indexedDB.open('yomiiro', 1)
    db.onerror = () => reject(db.error)
    db.onsuccess = () => {
      const tx = db.result.transaction('rows', 'readwrite')
      const rows = tx.objectStore('rows')
      const count = rows.count()
      rows.delete('broken')
      tx.oncomplete = () => {
        db.result.close()
        if (count.result !== 12) reject(Error('Lost legacy data'))
        else resolve()
      }
    }
  })
  const old = await read()
  if (old.rows.length !== 11) throw Error('Migration')
  const add = IDBObjectStore.prototype.add
  for (const error of ['QuotaExceededError', 'AbortError']) {
    let writes = 0
    IDBObjectStore.prototype.add = function (...args) {
      if (++writes === 3) throw new DOMException('simulated', error)
      return add.apply(this, args)
    }
    try { await fails(replace(old.revision, sample().slice(0, 5))) }
    finally { IDBObjectStore.prototype.add = add }
    if (writes !== 3 || JSON.stringify(await read()) !== JSON.stringify(old)) throw Error('Rollback')
  }
  const changed = await replace(old.revision, [])
  await fails(replace(old.revision, sample()))
  await replace(old.revision, [], changed)
  if ((await read()).rows.length) throw Error('Stale write')
}
check().then(() => document.title = 'PASS', error => document.title = 'FAIL ' + error.message)
