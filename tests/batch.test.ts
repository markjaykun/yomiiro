import { expect, test } from 'vitest'
import { catalog } from '../src/review/catalog'
import { studyPrompt } from '../src/review/assistant'
import { applyResponse, matchResponse, parseResponse, prepareBatch } from '../src/review/batch'
import { key, sample } from './sample'
import { validate } from '../src/library/graph'

const rows = sample()
const c = catalog(rows)
const ids = new Set([key(3)])
const batch = await prepareBatch(c,ids)
const sampleResponse = {schemaVersion:1,sessionRef:batch.id,results:[
  {sourceRef:'H001',explanation:'<script>inert</script>',remainingQuestion:'Next?'},
]}
const response = () => parseResponse(JSON.stringify(sampleResponse))

test('batch prompt uses temporary refs, without metadata or local identifiers', () => {
  const {text} = studyPrompt(c,ids,{prompt:'Explain',language:'en',batch})
  expect(text).toContain(batch.id)
  expect(text).toContain('Reference: H001')
  expect(text).not.toContain(key(3))
  expect(text).not.toContain(batch.items[0]!.source)
  expect(text).not.toMatch(/canary|Synthetic/)
  expect(studyPrompt(c,ids,{prompt:'Explain',language:'en'}).text).not.toContain('Reference:')
})

test('accepts a single complete fenced response with no surrounding prose', () => {
  const json = JSON.stringify(sampleResponse)
  const ticks = String.fromCharCode(96).repeat(3)
  for (const fence of [ticks,'~~~']) {
    const block = fence+'JSON  \r\n'+json+'\r\n'+fence
    expect(parseResponse(' \uFEFF'+block+' ')).toEqual(response())
    expect(parseResponse(fence+'\n'+json+'\n'+fence)).toEqual(response())
    for (const bad of [block+block,'intro\n'+block,block+'\nextra',block.slice(0,-1),
      block.replace('JSON','js'),block.replace('H001','BAD'),block.replace(json,json+json),
      block.replace(json,' '.repeat(1048576)+json)]) expect(() => parseResponse(bad)).toThrow()
  }
})

test('strict parser rejects injection fields, duplicate refs, oversize and invalid formats', () => {
  for (const value of [
    {...sampleResponse,schemaVersion:2},
    {...sampleResponse,results:[{...sampleResponse.results[0],status:'understood'}]},
    {...sampleResponse,results:[...sampleResponse.results,...sampleResponse.results]},
    {...sampleResponse,results:[{sourceRef:'H001',explanation:'  '}]},
    {...sampleResponse,results:[{sourceRef:'H001',explanation:'a'.repeat(131073)}]},
  ]) expect(() => parseResponse(JSON.stringify(value))).toThrow()
  expect(() => parseResponse('not JSON')).toThrow()
  expect(() => parseResponse(' '.repeat(1048577))).toThrow()
})

test('match only stored session references, reject unknown refs, detect source change and duplicate', async () => {
  await expect(matchResponse(c,[],response())).rejects.toThrow()
  await expect(matchResponse(c,[batch],{...response(),results:[{sourceRef:'H999',explanation:'No'}]})).rejects.toThrow()
  const match = await matchResponse(c,[batch],response())
  expect(match[0]).toMatchObject({available:true,duplicate:false,id:key(3)})
  const saved = applyResponse(rows,match)
  expect(saved.slice(0,rows.length)).toEqual(rows)
  expect(saved.at(-1)).toMatchObject({type:'learning',highlight:key(3),explanation:'<script>inert</script>',question:'Next?'})
  expect((await matchResponse(catalog(saved),[batch],response()))[0]?.duplicate).toBe(true)
  expect(() => applyResponse(saved,match)).toThrow()
  const moved = validate(rows.map(r => r.type === 'segment' ? {...r,start:1,end:5} : r))
  expect((await matchResponse(catalog(moved),[batch],response()))[0]?.available).toBe(false)
  expect((await matchResponse(catalog(rows,new Set([key(4)])),[batch],response()))[0]?.available).toBe(false)
})

test('multi-document references are unique, import subset preserves unapproved records', async () => {
  const base = rows.find(r => r.type === 'highlight')!
  const part = rows.find(r => r.type === 'segment')!
  const doc = rows.find(r => r.type === 'document')!
  const all = validate([...rows,{...doc,id:key(30),identity:'b'.repeat(64)},
    {...base,id:key(31),document:key(30)},{...part,id:key(32),highlight:key(31)}])
  const cat = catalog(all)
  const selected = new Set([key(3),key(31)])
  const b = await prepareBatch(cat,selected)
  const prompt = studyPrompt(cat,selected,{prompt:'Explain',language:'en',batch:b}).text
  expect(prompt).toContain('Reference: H001')
  expect(prompt).toContain('Reference: H002')
  const matched = await matchResponse(cat,[b],{schemaVersion:1,sessionRef:b.id,results:[
    {sourceRef:'H001',explanation:'One'},{sourceRef:'H002',explanation:'Two'},
  ]})
  const saved = applyResponse(all,[matched[1]!])
  expect(saved.slice(0,all.length)).toEqual(all)
  expect(saved.at(-1)).toMatchObject({type:'learning',highlight:key(31),explanation:'Two'})
})

test('deleted, reattached and replaced sources cannot reuse a reviewed answer', async () => {
  const preview = await matchResponse(c,[batch],response())
  for (const changed of [
    [], validate(rows.map(r => r.type === 'segment' ? {...r,start:2,end:6} : r)),
    validate(rows.map(r => r.type === 'document' ? {...r,identity:'c'.repeat(64)} : r)),
  ]) {
    const [item] = await matchResponse(catalog(changed),[batch],response())
    expect(item?.available).toBe(false)
    expect(item?.entry).toBeUndefined()
    expect(() => applyResponse(changed,preview)).toThrow()
  }
})

test('100 approved answers validate together, excess results and partial failures save nothing', async () => {
  const mark = rows.find(r => r.type === 'highlight')!
  const part = rows.find(r => r.type === 'segment')!
  const large = validate([...rows,...Array.from({length:100},(_,i) => [
    {...mark,id:key(100+i)},{...part,id:key(200+i),highlight:key(100+i)},
  ]).flat()])
  const cat = catalog(large)
  const selection = new Set(cat.entries.map(e => e.mark.id))
  await expect(prepareBatch(cat,selection)).rejects.toThrow()
  selection.delete(key(3))
  const b = await prepareBatch(cat,selection)
  const results = b.items.map(item => ({sourceRef:item.ref,explanation:'Answer'}))
  const data = {schemaVersion:1,sessionRef:b.id,results}
  const matches = await matchResponse(cat,[b],parseResponse(JSON.stringify(data)))
  expect(applyResponse(large,matches)).toHaveLength(large.length+100)
  expect(() => parseResponse(JSON.stringify({...data,results:[...results,...results]}))).toThrow()
  expect(() => applyResponse(large,[matches[0]!,{...matches[1]!,available:false}])).toThrow()
  expect(large.some(r => r.type === 'learning')).toBe(false)
})
