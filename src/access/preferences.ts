import { transaction } from '../library/database'

const key = 'capture.singleKey'
export async function singleKey() {
  try {
    const value = await transaction<unknown>(['device'],'readonly',(tx,done) => {
      const request = tx.objectStore('device').get(key)
      request.onsuccess = () => done(request.result)
    })
    return value === undefined || value === true
  } catch { return false }
}
export function setSingleKey(value:boolean) {
  return transaction(['device'],'readwrite',(tx,done) => {
    tx.objectStore('device').put(value,key)
    done(true)
  })
}
