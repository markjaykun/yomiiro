import { expect, test } from 'vitest'
import { rasterSize } from '../src/pdf/raster'

test('render at physical display width without shrinking the original page', () => {
  expect(rasterSize(612,792,320)).toEqual({width:612,height:792})
  expect(rasterSize(612,792,760*2)).toEqual({width:1520,height:1968})
  expect(rasterSize(612,792,950.25)).toEqual({width:951,height:1231})
})

test('limit rounded bitmap dimensions and area even at extreme zoom', () => {
  expect(rasterSize(612,792,5000)).toEqual({width:1757,height:2274})
  expect(rasterSize(400,800,8192)).toEqual({width:1414,height:2828})
  expect(rasterSize(10,300,4096)).toEqual({width:136,height:4080})
  expect(rasterSize(300,10,8192)).toEqual({width:4096,height:137})
  expect(rasterSize(2000,2000,8192)).toEqual({width:2000,height:2000})
})

test('reject invalid page geometry and untrusted targets before allocation', () => {
  for (const n of [0,-1,0.5,4097,Infinity,NaN]) expect(() => rasterSize(n,1,100)).toThrow()
  expect(() => rasterSize(2001,2000,100)).toThrow()
  for (const n of [-1,Infinity,NaN]) expect(() => rasterSize(1,1,n)).toThrow()
})
