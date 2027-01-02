import { z } from 'zod'
import { transaction } from '../library/database'

// Store template identifiers only. Never retain a question or an edited prompt.
const key = 'study.tasks'
const id = z.union([z.uuid(), z.string().regex(/^(explain|custom|[0-5])$/)])
const schema = z.strictObject({
  pins: z.tuple([id.nullable(),id.nullable(),id.nullable()]),
  recent: z.array(id).max(3).nullable(),
})
export type TaskPreferences = z.infer<typeof schema>
export type TaskChange =
  | {pin:string, slot:number}
  | {remember:boolean}
  | {copied:string}

export function updateTasks(value:unknown, change?:TaskChange) {
  const state:TaskPreferences = schema.safeParse(value).data ?? {pins:[null,null,null],recent:null}
  if (!change) return state
  if ('remember' in change) state.recent = change.remember ? state.recent ?? [] : null
  if ('pin' in change) {
    const slot = z.int().min(0).max(3).parse(change.slot)
    const task = id.parse(change.pin)
    const old = state.pins.indexOf(task)
    if (old >= 0) state.pins[old] = null
    if (slot) state.pins[slot-1] = task
  }
  if ('copied' in change && state.recent && change.copied !== 'custom')
    state.recent = [id.parse(change.copied),...state.recent.filter(item => item !== change.copied)].slice(0,3)
  return state
}

export function taskPreferences(change?:TaskChange) {
  return transaction<TaskPreferences>(['device'],change ? 'readwrite' : 'readonly',(tx,done) => {
    const device = tx.objectStore('device')
    const request = device.get(key)
    request.onsuccess = () => {
      try {
        const state = updateTasks(request.result,change)
        if (change && !('copied' in change && !state.recent)) {
          if (!state.pins.some(Boolean) && !state.recent) device.delete(key)
          else device.put(state,key)
        }
        done(state)
      } catch { tx.abort() }
    }
  })
}
