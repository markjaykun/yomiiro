import { describe, expect, test } from 'vitest'
import { maxRuns, validLayout, type PdfLayout } from '../src/pdf/layout'
import { normalizePdfRadicals } from '../src/pdf/text'

const layout:PdfLayout = {
  version:1,width:60.5,height:100,order:[1,0],
  runs:[
    {start:0,end:4,x:1,y:2,size:12,scale:1,angle:0,dir:'ltr',font:'serif'},
    {start:5,end:7,x:1,y:20,size:12,scale:1,angle:90,dir:'ltr',font:'sans-serif'},
  ],
}
const valid = (value:unknown) => validLayout(value,'abcd\n文字',61,100)

describe('PDF raster layout',() => {
  test('folds only compatibility radicals, without changing UTF-16 offsets',() => {
    const sample = '⼤切 ⾊ ⺟ ⻳ ⺀ Ａ ﬃ ① 神'
    const normalized = normalizePdfRadicals(sample)
    expect(normalized).toBe('大切 色 母 龟 ⺀ Ａ ﬃ ① 神')
    expect(normalized.length).toBe(sample.length)
  })
  test('checks bitmap correspondence, schema and verified order',() => {
    expect(valid(layout)).toBe(true)
    for (const bad of [{version:2},{width:60},{height:Infinity},{order:[0,0]},
      {order:[1,undefined]},{order:[1,,]},{order:[0,2]},{html:'<span>'},{runs:[]}]) {
      expect(valid({...layout,...bad})).toBe(false)
    }
  })
  test('rejects invalid canonical ranges, numeric geometry and nonlocal CSS',() => {
    const [,second] = layout.runs
    for (const bad of [{end:3},{end:5},{start:-1},{x:NaN},{y:1e6},{size:0},{scale:Infinity},
      {scale:-1},{angle:45},{dir:'auto'},{font:'url(remote)'},{extra:'span'}]) {
      expect(valid({...layout,runs:[{...layout.runs[0],...bad},second]})).toBe(false)
    }
    expect(valid({...layout,runs:Array(maxRuns+1).fill(layout.runs[0])})).toBe(false)
  })
})
