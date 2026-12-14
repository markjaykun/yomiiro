import { z } from 'zod'
import { remove, validate } from '../library/graph'
import { requireValid, type Row } from '../library/records'
import { meta, revised, type Of } from './edit'

const starters = [
  ['#72bafd', 'Interesting idea', '興味深い考え', 'Suggest related applications and ask which to explore.', '関連する応用を挙げ、どれを掘り下げるか聞いてください。'],
  ['#ff8686', 'Unclear', '疑問', 'Explain prerequisites with an example and check understanding.', '前提と原理を例で説明し、理解を確認してください。'],
  ['#72d6a0', 'New learning', '新しい学び', 'Offer a misconception and a short exercise.', 'よくある誤解と短い練習問題を示してください。'],
  ['#ffdb66', 'Remember', '覚える', 'Summarize and suggest a memory aid.', '要点と覚え方を示してください。'],
  ['#c7a4ff', 'Explore further', '深掘り', 'Suggest deeper questions and research directions.', 'さらに考える問いと調査の方向を提案してください。'],
  ['#ffa963', 'Action item', '行動', 'List steps, prerequisites and risks.', '手順、前提、リスクをまとめてください。'],
] as const

export function defaults(ja: boolean): Of<'tag'>[] {
  return starters.map(([color,en,jp,guide,local],order) => ({
    type: 'tag', id: '685e1d05-0fda-4bd1-a8aa-ec33273cf00' + order, created: 0, updated: 0,
    revision: 0, order, color, name: ja ? jp : en, instruction: ja ? local : guide,
    description: '', shortcut: String(order + 1), archived: false,
  }))
}
export function tags(rows: Row[]) {
  return rows.filter((r): r is Of<'tag'> => r.type === 'tag').sort((a,b) => a.order - b.order || a.id.localeCompare(b.id))
}

export const statuses = ['unreviewed','reviewing','understood','archived'] as const
const id = z.uuid()
const short = z.string().max(512)
const text = z.string().max(131072)
export const change = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('note'), id: id.optional(), highlight: id.optional(), text: text.min(1) }),
  z.strictObject({ op: z.literal('delete'), id }),
  z.strictObject({ op: z.literal('status'), ids: z.array(id).min(1), status: z.enum(statuses) }),
  z.strictObject({ op: z.literal('retag'), id, tag: id }),
  z.strictObject({ op: z.literal('defaults') }),
  z.strictObject({ op: z.literal('removeTag'), id, replacement: id.optional() }),
  z.strictObject({ op: z.literal('tag'), id: id.optional(), name: short.trim().min(1),
    description: text, instruction: text, shortcut: z.string().regex(/^[a-z0-9]$/).optional(),
    order: z.int().nonnegative(), color: z.string().regex(/^#[a-f0-9]{6}$/i), archived: z.boolean() }),
])
export type Change = z.infer<typeof change>

export function edit(input: Row[], document: string, cmd: Change, ja: boolean) {
  let rows = [...input]
  const own = (id: string) => rows.find(r => r.id === id && 'document' in r && r.document === document)
  const palette = tags(rows)
  const active = (id?: string) => palette.some(t => t.id === id && !t.archived)
  switch (cmd.op) {
    case 'note': {
      const old = cmd.id && own(cmd.id)
      requireValid(!cmd.id || (old && old.type === 'note' && old.highlight === cmd.highlight))
      requireValid(!cmd.highlight || own(cmd.highlight)?.type === 'highlight')
      if (old) rows = rows.map(r => r === old ? { ...revised(r), text: cmd.text } : r)
      else rows.push({ ...meta(), type: 'note', document, highlight: cmd.highlight, text: cmd.text })
      break
    }
    case 'delete': {
      const r = own(cmd.id)
      requireValid(r?.type === 'highlight' || r?.type === 'note')
      return remove(rows, cmd.id)
    }
    case 'status': {
      const ids = new Set(cmd.ids)
      rows = rows.map(r => r.type === 'highlight' && r.document === document && ids.delete(r.id)
        ? { ...revised(r), status: cmd.status } : r)
      requireValid(!ids.size)
      break
    }
    case 'retag':
      requireValid(active(cmd.tag) && own(cmd.id)?.type === 'highlight')
      rows = rows.map(r => r.type === 'highlight' && r.id === cmd.id ? { ...revised(r), tag: cmd.tag } : r)
      break
    case 'removeTag':
      requireValid(palette.length > 1 && palette.some(t => t.id === cmd.id))
      rows = rows.filter(r => r.id !== cmd.id).map(r => {
        if (r.type !== 'highlight' || r.tag !== cmd.id) return r
        requireValid(cmd.replacement && cmd.replacement !== cmd.id && active(cmd.replacement))
        return { ...revised(r), tag: cmd.replacement }
      })
      break
    case 'defaults': {
      const reset = defaults(ja)
      const custom = palette.filter(t => !reset.some(d => d.id === t.id))
      rows = [...rows.filter(r => r.type !== 'tag'), ...reset, ...custom.map((t,i) =>
        ({ ...revised(t), order: reset.length + i, shortcut: reset.some(d => d.shortcut === t.shortcut) ? undefined : t.shortcut }))]
      break
    }
    case 'tag': {
      const { id, op, ...values } = cmd
      const old = palette.find(t => t.id === id)
      requireValid(!id || old)
      const sorted = palette.filter(t => t !== old)
      sorted.splice(values.order, 0, { ...old ? revised(old) : meta(), type: 'tag', ...values, shortcut: values.shortcut })
      rows = [...rows.filter(r => r.type !== 'tag'), ...sorted.map((t,order) => t.order === order ? t : { ...revised(t), order })]
    }
  }
  return validate(rows)
}
