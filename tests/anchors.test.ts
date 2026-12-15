import { expect, test } from 'vitest'
import { candidates, candidateLimit, pinSelection, probeFor, proof } from '../src/reading/anchors'

test('require a unique proof of quote and context across the complete rendered scope', async () => {
  const span = { quote: '猫 🐾', prefix: '前', suffix: '後', start: 1, end: 5 }
  const lookup = (...texts: string[]) => candidates(texts.map((text,i) => ({ text, offset: i * 50 })), 'a', probeFor(span))
  const expected = await proof('a', span)
  expect(await lookup('other', '前猫 🐾後')).toEqual([{ start: 51, hash: expected }])
  expect(await lookup('前猫 🐾後', '猫 🐾')).toHaveLength(2)
  expect(await lookup('前猫 🐈後')).toEqual([])
  expect((await lookup('別猫 🐾後'))?.[0]?.hash).not.toBe(expected)
  expect(await proof('b', span)).not.toBe(expected)
  expect(JSON.stringify(probeFor(span))).not.toContain(span.quote)
})

import { resolve } from '../src/reading/restore'
import { sample } from './sample'

test('refuse replayed evidence and ambiguous overlapping placements', async () => {
  const part = sample().find(r => r.type === 'segment')!
  const lookup = async (nonce: string) => ({ start: 2, hash: await proof(nonce,part) })
  expect((await resolve([part], async () => [[await lookup('old')]])).size).toBe(0)
  expect((await resolve([part, { ...part, id: crypto.randomUUID() }], async task =>
    task.op === 'locate' && [[await lookup(task.nonce)], [await lookup(task.nonce)]])).size).toBe(0)
})

test('resolve repeated quotes by context without guessing on ties or truncated scans', async () => {
  const part = { ...sample().find(r => r.type === 'segment')!, quote:'猫', prefix:'黒い', suffix:'です', start:2, end:3 }
  const locate = (text:string) => resolve([part], async task => task.op === 'locate' &&
    Promise.all(task.probes.map(probe => candidates([{ text, offset:0 }],task.nonce,probe))))
  expect((await locate('白い猫です。黒い猫です')).get(part.id)?.start).toBe(8)
  expect((await locate('黒い猫です。黒い猫です')).size).toBe(0)
  expect((await locate('白い猫です')).size).toBe(0)
  expect((await locate('黒い猫です' + '猫'.repeat(candidateLimit))).size).toBe(0)
})

test('preserve either identical passage but never jump to a surviving copy', async () => {
  const base = sample().find(r => r.type === 'segment')!
  const blocks = [0,4].map(offset => ({offset,text:base.quote}))
  for (const start of [0,4]) {
    const selected = await pinSelection(blocks,{ ...base,start,end:start+4 })
    expect(selected?.hint).toMatch(/^positions-v1:[a-f0-9]{64}$/)
    const part = { ...base,...selected }
    const locate = (scope:typeof blocks) => resolve([part],async task => task.op === 'locate' &&
      [await candidates(scope,task.nonce,probeFor(part))])
    expect((await locate(blocks)).get(part.id)?.start).toBe(start)
    expect((await locate(blocks.slice(0,1))).size).toBe(0)
    expect((await locate([...blocks,{offset:8,text:base.quote}])).size).toBe(0)
    expect((await locate(blocks.map(b => ({...b,offset:b.offset+1})))).size).toBe(0)
  }
})

test('require a unique proof even when some candidates cannot be painted', async () => {
  const part = { ...sample().find(r => r.type === 'segment')!, quote:'cat', prefix:'black ', suffix:'', start:6, end:9 }
  const lookup = (text:string, unavailable:number) => resolve([part], async task => task.op === 'locate' &&
    [(await candidates([{text,offset:0}],task.nonce,task.probes[0]!))
      ?.map(hit => ({...hit,unavailable:hit.start === unavailable})) ?? null])
  expect((await lookup('black cat white cat',16)).get(part.id)?.start).toBe(6)
  expect((await lookup('black cat white cat',6)).size).toBe(0)
  expect((await lookup('black cat black cat',16)).size).toBe(0)
})

test('pin a selection beyond the proof limit, including overlapping text', async () => {
  const blocks = [{text:'a'.repeat(200),offset:0}]
  const span = {quote:'aaa',prefix:'a'.repeat(64),suffix:'a'.repeat(64),start:110,end:113}
  const part = (await pinSelection(blocks,span))!
  expect((await candidates(blocks,'new',probeFor(part)))).toEqual([{start:110,hash:await proof('new',part)}])
  expect(JSON.stringify(probeFor(part))).not.toContain(part.hint!)
})
