import { test,expect } from 'vitest'
import { sample,key } from './sample'
import { catalog } from '../src/review/catalog'
import { meta } from '../src/reading/edit'
import { validate } from '../src/library/graph'

test('intersect date, note, site, tag and status and union nested collections once',() => {
  const rows = sample()
  const doc = rows.find(r => r.type === 'document')!
  doc.link = 'https://example.invalid/read'
  const c = catalog(validate([...rows,
    { ...meta(),id:key(12),type:'collection',parent:key(8),name:'Child' },
    { ...meta(),type:'membership',collection:key(12),document:doc.id },
  ]))
  const filter = { site:'example.invalid',tag:key(2),query:'ＰＲＩＶＡＴＥ',status:'queue',
    collections:[key(8),key(12)],from:1,until:2 }
  expect(c.search(filter).results).toHaveLength(1)
  expect(c.search({ ...filter,until:1 }).results).toHaveLength(0)
  expect(c.search({ ...filter,status:'understood' }).results).toHaveLength(0)
  expect(c.search({ query:'読み' }).results).toHaveLength(1)
  expect(c.search({ query:'Document canary' }).documentNotes).toHaveLength(1)
  expect(c.search({ query:'Document canary' }).results).toHaveLength(0)
  expect(catalog(rows,new Set([key(4)])).search({ status:'detached' }).results).toHaveLength(1)
})

import { organize } from '../src/review/organize'

test('membership is idempotent and deleting parents preserves documents',() => {
  const rows = organize(sample(),{ op:'collection',name:'Nested',parent:key(8) })
  const collection = rows.at(-1)!.id
  const assign = { op:'membership' as const,collection,documents:[key(1),key(1)],add:true }
  const added = organize(rows,assign)
  expect(organize(added,assign)).toEqual(added)
  expect(() => organize(added,{op:'collection',id:key(8),name:'Loop',parent:collection})).toThrow()
  const retained = organize(added,{op:'remove',id:key(8)})
  expect(catalog(retained).search({collections:[collection]}).results).toHaveLength(1)
  expect(catalog(retained).collections[0]?.parent).toBeUndefined()
  expect(catalog(organize(retained,{...assign,add:false})).documents).toHaveLength(1)
})

test('reject a stale bulk selection in its entirety',() => {
  const rows = sample()
  expect(() => organize(rows,{op:'review',ids:[key(3),key(8)],status:'understood'})).toThrow()
  expect(rows.find(r => r.id === key(3))).toMatchObject({status:'reviewing'})
  expect(organize(rows,{op:'review',ids:[key(3)],status:'archived'}).find(r => r.id === key(3)))
    .toMatchObject({status:'archived',tag:key(2)})
})
