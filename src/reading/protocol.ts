import type { Probe } from './anchors'
import type { Change } from './library'
import type { Row } from '../library/records'

export type Swatch = { name: string, color: string, key?: string }
export type Paint = { start: number, end: number, color: string }
export type Task =
  | { op: 'locate', nonce: string, probes: Probe[] }
  | { op: 'render', marks: Paint[], palette: Swatch[], version: string, singleKey: boolean }
  | { op: 'fingerprint' | 'selection' | 'snapshot' | 'title' }
  | { op: 'claim', ticket: string }
  | { op: 'jump', start: number, end: number }
  | { op: 'hide', value: boolean }

export type Action = Change
  | { op: 'capture', tag: string, reconnect?: string, confirmation?: string }
  | { op: 'undo' }
  | { op: 'snapshot' }
  | { op: 'source' }
  | { op: 'jump', id: string }
  | { op: 'hide', value: boolean }

export type View = {
  learningCounts?:Record<string,number>, revision:string, version: string, embedded?:string, site: string, rows: Row[], live: Record<string, number>,
  counts: Record<string, number>, undo: boolean, incomplete: boolean,
  binding?: string, hidden?: boolean, singleKey?: boolean
}

declare global {
  var yomiiroRead: ((epoch: string, task: Task) => Promise<unknown>) | undefined
  var yomiiroEpoch: string | undefined
}
