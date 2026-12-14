import { expect,test } from 'vitest'
import { sample } from './sample'
import { context } from '../src/review/context'

test('missing, ambiguous and outdated evidence never silently promotes a context',() => {
  const part = sample().find(r => r.type === 'segment')!
  const snapshot = sample().find(r => r.type === 'snapshot')!
  expect(context(part,'paragraph',0)).toBeNull()
  expect(context(part,'full',0,snapshot)).toEqual({ range:{block:0,start:0,end:4} })
  snapshot.blocks.push(...snapshot.blocks)
  expect(context(part,'full',0,snapshot)).toBeNull()
  expect(context({ ...part,quote:'changed' },'section',0,snapshot)).toBeNull()
  expect(context({ ...part,wholeRun:true,prefix:'a猫🌏',suffix:'abc' },'custom',1))
    .toEqual({ before:'🌏',after:'a' })
})
test('sections stop at headings and partial snapshots stay labelled',() => {
  const part = sample().find(r => r.type === 'segment')!
  const snapshot = sample().find(r => r.type === 'snapshot')!
  snapshot.complete = false
  snapshot.blocks = [{kind:'heading',text:'Topic'},...snapshot.blocks,{kind:'paragraph',text:'Nearby'},
    {kind:'heading',text:'Unrelated'}]
  expect(context(part,'section',0,snapshot)).toEqual({ before:'Topic\n',after:'\nNearby',partial:true })
})

test('simple table labels require a matching snapshot and paragraph consent',() => {
  const part = { ...sample().find(r => r.type === 'segment')!, wholeRun:true, quote:'42',prefix:'',suffix:'' }
  const snapshot = sample().find(r => r.type === 'snapshot')!
  snapshot.blocks = [{kind:'cell',text:'Count'},{kind:'cell',text:'猫'},
    {kind:'cell',text:'42',columnLabel:0,rowLabel:1}]
  expect(context(part,'paragraph',0,snapshot)?.before).toBe('Count\n猫\n')
  expect(context(part,'quote',0,snapshot)).toEqual({})
  expect(context(part,'paragraph',0)?.before).toBe('')
})
