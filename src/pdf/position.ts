import { transaction } from '../library/database'
import { maxPages } from './limits'

// A saved document ID is enough. Never build a history of unmarked files.
export function position(identity:string, page?:number) {
  return transaction<number>(['rows','device'],page ? 'readwrite' : 'readonly',(tx,done) => {
    const lookup = tx.objectStore('rows').index('identity').get(identity)
    lookup.onsuccess = () => {
      if (lookup.result?.kind !== 'pdf') return done(1)
      const key = 'pdf.page.'+lookup.result.id
      const device = tx.objectStore('device')
      if (page) {
        if (page === 1) device.delete(key)
        else device.put(page,key)
        return done(page)
      }
      const last = device.get(key)
      last.onsuccess = () => done(Number.isInteger(last.result) && last.result > 0 &&
        last.result <= maxPages ? last.result : 1)
    }
  }).catch(() => 1)
}
