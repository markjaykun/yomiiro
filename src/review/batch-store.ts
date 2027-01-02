import { z } from 'zod'
import { transaction } from '../library/database'
import { session, type Batch } from './batch'

const deviceKey = 'study.batches'
function stored(value:unknown):Batch[] {
  const parsed = z.array(session).max(5).safeParse(value)
  return parsed.success ? parsed.data : []
}
export function rememberBatch(batch:Batch, revision:string) {
  return transaction<void>(['device','meta'],'readwrite',(tx,done) => {
    const rev = tx.objectStore('meta').get('revision')
    rev.onsuccess = () => {
      if (rev.result !== revision) return tx.abort()
      const device = tx.objectStore('device')
      const get = device.get(deviceKey)
      get.onsuccess = () => {
        const recent = stored(get.result).filter(b => b.id !== batch.id)
        device.put([batch,...recent].slice(0,5),deviceKey)
        done()
      }
    }
  })
}
export function readBatches() {
  return transaction<Batch[]>(['device'],'readonly',(tx,done) => {
    const get = tx.objectStore('device').get(deviceKey)
    get.onsuccess = () => done(stored(get.result))
  })
}
export function clearBatches() {
  return transaction<void>(['device'],'readwrite',(tx,done) => {
    tx.objectStore('device').delete(deviceKey)
    done()
  })
}

// Clear and eviction do not change the library revision. Check the mapping
// inside the same transaction that saves the approved explanations.
export function requireBatch(id:string) {
  return (device:IDBObjectStore) => {
    const get = device.get(deviceKey)
    get.onsuccess = () => {
      if (!stored(get.result).some(batch => batch.id === id)) device.transaction.abort()
    }
  }
}
