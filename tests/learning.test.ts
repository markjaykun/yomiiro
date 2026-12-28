import { expect, test } from 'vitest'
import { key, sample } from './sample'
import { remove, validate } from '../src/library/graph'
import { decrypt, encrypt } from '../src/library/payload'
import { merge } from '../src/library/merge'
import { mark } from '../src/reading/edit'
import { changeLearning, sourceKey } from '../src/review/learning'
import { catalog } from '../src/review/catalog'
import { studyPrompt } from '../src/review/assistant'

const rows = sample()
const entry = catalog(rows).entries[0]!
const source = await sourceKey(entry)
const draft = {explanation:'<img src="private">',question:'Next step?'}
const saved = changeLearning(rows,key(3),source,draft)
const item = saved.at(-1)!

test('answers are independent of review status, quotes and even explicitly shared notes', () => {
  expect(saved.slice(0,-1)).toEqual(rows)
  const prompt = studyPrompt(catalog(saved),new Set([key(3)]),{
    prompt:'Read',language:'en',notes:new Set([key(5),item.id]),
  })
  expect(prompt.text).toContain('Private canary')
  expect(prompt.text).not.toMatch(/private|Next step/)
  expect(changeLearning(saved,key(3),source,undefined,item.id)).toEqual(rows)
  for (const id of [key(1),key(3)]) expect(remove(saved,id)).not.toContainEqual(item)
})

test('reject duplicates, empty explanations, missing passages and unrelated edits', () => {
  for (const edit of [
    () => changeLearning(saved,key(3),source,draft),
    () => changeLearning(rows,key(3),source,{...draft,explanation:' '}),
    () => changeLearning(rows,key(99),source,draft),
    () => changeLearning(saved,key(3),source,draft,key(5)),
    () => changeLearning(saved,key(3),'f'.repeat(64),draft,item.id),
    () => validate([...rows,{...item,document:key(2)}]),
  ]) expect(edit).toThrow()
  expect(changeLearning(saved,key(3),source,{...draft,question:''},item.id).at(-1))
    .toMatchObject({id:item.id,revision:1,question:''})
})

test('changed ranges invalidate reuse and full overlap cannot erase an explanation', async () => {
  const part = entry.segments[0]!
  const moved = {...part,start:3,end:7}
  expect(await sourceKey({...entry,segments:[moved]})).not.toBe(source)
  expect(() => mark(saved,key(1),key(2),part,new Map([[part.id,part]]))).toThrow()
})

test('encrypted restore preserves multiple answers and repeated restore is idempotent', async () => {
  const both = changeLearning(saved,key(3),source,{...draft,explanation:'Another answer'})
  const password = 'Synthetic password only'
  const bytes = await encrypt(both,password)
  const restored = await decrypt(bytes,password)
  expect(restored).toEqual(both)
  expect(await merge(restored,restored)).toEqual(both)
})

test('search and learning filters are independent of review status', () => {
  const c = catalog(saved)
  expect(c.search({learning:'open',status:'reviewing',query:'NEXT STEP'}).results).toHaveLength(1)
  expect(c.search({learning:'open'}).documentNotes).toHaveLength(0)
  expect(c.search({learning:'saved'}).documentNotes).toHaveLength(0)
  expect(c.search().documentNotes).toHaveLength(1)
  expect(c.search({learning:'saved',query:'img'}).results).toHaveLength(1)
  expect(c.search({learning:'open',status:'understood'}).results).toHaveLength(0)
  const resolved = catalog(changeLearning(saved,key(3),source,{...draft,question:''},item.id))
  expect(resolved.search({learning:'open'})).toEqual({sources:[],results:[],documentNotes:[]})
  expect(resolved.search({learning:'saved'}).results).toHaveLength(1)
})

test('a follow-up shares only one explicitly chosen explanation as inert reference text', () => {
  const c = catalog(changeLearning(saved,key(3),source,{...draft,explanation:'Unrelated'}))
  const ask = {prompt:'Compare',language:'en',explanationId:item.id}
  const {text} = studyPrompt(c,new Set([key(3)]),ask)
  expect(text).toContain('Prior explanation')
  expect(text).toContain('private')
  expect(text).not.toMatch(/Next step|Unrelated|canary|<img/)
  expect(() => studyPrompt(c,new Set([key(3)]),{...ask,explanationId:key(5)})).toThrow()
})
