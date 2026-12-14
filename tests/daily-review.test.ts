import { describe,expect,it } from 'vitest'
import { catalog } from '../src/review/catalog'
import { eligible,outcome,reviewItem,startReview } from '../src/review/daily'
import type { Row } from '../src/library/records'
import type { Of } from '../src/reading/edit'
import { key,sample } from './sample'

const rows = sample()
const mark = rows[2] as Of<'highlight'>
const segment = rows[3] as Of<'segment'>
const add = (id:number,status:Of<'highlight'>['status'],created:number,detached = false):Row[] => [
  {...mark,id:key(id),status,created}, {...segment,id:key(id+100),highlight:key(id),detached},
]
describe('Review today',() => {
  it('counts only attached queue highlights and freezes at most five IDs in stable priority order',() => {
    expect(startReview([]).ids).toEqual([])
    expect(startReview(catalog(rows).entries).ids).toEqual([mark.id])
    const all = [...rows,...add(20,'unreviewed',5),...add(19,'unreviewed',5),...add(21,'reviewing',2),
      ...add(22,'unreviewed',1),...add(23,'unreviewed',0),...add(24,'reviewing',0,true),
      ...add(25,'reviewing',0),...add(26,'understood',0)]
    const entries = catalog(all,new Set([key(125)])).entries.reverse()
    expect(eligible(entries)).toHaveLength(6)
    const session = startReview(entries)
    expect(session.ids).toEqual([mark.id,key(21),key(23),key(22),key(19)])
    expect(startReview(entries.filter(e => e.mark.id !== key(20))).ids).toEqual(session.ids)
    entries.length = 0
    expect(session.ids).toHaveLength(5)
  })

  it('re-reads attached segments and notes, never returning unavailable highlights',() => {
    const item = reviewItem(rows,mark.id,new Set())
    expect(item?.segments.map(s => s.quote)).toEqual(['例 📚'])
    expect(item?.annotations.map(n => n.text)).toEqual(['Private canary'])
    expect(reviewItem(rows,mark.id,new Set([segment.id]))).toBeUndefined()
    expect(reviewItem([...rows,...add(30,'unreviewed',1,true)],key(30),new Set())).toBeUndefined()
    expect(reviewItem(rows,key(99),new Set())).toBeUndefined()
  })

  it('builds no write for an unchanged status and never edits a stale snapshot',() => {
    const snapshot = { rows,revision:'fresh' }
    expect(outcome(snapshot,'fresh',mark,'reviewing')).toBeUndefined()
    expect(() => outcome(snapshot,'stale',mark,'understood')).toThrow('Stale review item')
    const edited = outcome(snapshot,'fresh',mark,'understood')!
    expect(edited[2]).toMatchObject({id:mark.id,status:'understood',revision:1})
    expect(edited.slice(3)).toEqual(rows.slice(3))
    expect(mark.status).toBe('reviewing')
  })
})
