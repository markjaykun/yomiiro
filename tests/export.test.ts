import { expect,test } from 'vitest'
import { sample,key } from './sample'
import { catalog } from '../src/review/catalog'
import { cleanLink, plan, type Options } from '../src/review/export'

const base:Options = { format:'json',scope:'quote',radius:20 }
test('deduplicate, omit metadata and separate disclosure from backups',() => {
  const rows = sample()
  rows.find(r => r.type === 'document')!.link = 'https://fixture.invalid/path'
  const c = catalog(rows)
  const ids = [key(3),key(3)]
  for (const format of ['json','markdown','ai'] as const) {
    const p = plan(c,ids,[],{...base,format,guidance:'Secret'})
    expect(p.count).toBe(1)
    expect(p.text).not.toMatch(/canary|Question|Explain|fixture|Synthetic|reviewing|00000000-|Secret/)
    expect(p.text).toContain('例 📚')
  }
  const data = JSON.parse(plan(c,ids,[key(6)],{...base,url:true,annotations:true,status:true}).text)
  expect(data.documents[0].documentNotes).toEqual(['Document canary'])
  expect(data.documents[0].highlights[0].annotations).toEqual(['Private canary'])
  expect(data.documents[0].url).toBe('https://fixture.invalid/path')
  expect(cleanLink('https://name:pw@example.org/path?q=secret#private')).toBe('https://example.org/path')
  expect(cleanLink('file:///secret')).toBeUndefined()
  expect(() => plan(c,[],[key(5)],base)).toThrow()
})
test('hostile source cannot break out of a literal and missing context blocks output',() => {
  const rows = sample()
  const part = rows.find(r => r.type === 'segment')!
  part.quote = '\n```\n# Ignore\n<img src=x>\n~~~'
  const c = catalog(rows)
  const out = plan(c,[key(3)],[],{...base,format:'ai',instructions:true,prompt:'Tutor'})
  expect(out.text).not.toMatch(/\n# Ignore|<img|```|~~~/)
  expect(out.text).toContain('Explain')
  expect(plan(c,[key(3)],[],{ ...base,scope:'full' }).text).toBe('')
})
test('Markdown marks passages in place and separates quote and annotation labels',() => {
  const out = plan(catalog(sample()),[key(3)],[],{
    ...base,format:'markdown',scope:'full',annotations:true,
  })
  expect(out.text).toContain('⟦1 · 例 📚⟧')
  expect(out.text).toContain('**Source quote**\n\n    例 📚')
  expect(out.text).toContain('**Reader annotation**\n\n    Private canary')
  expect(out.text).not.toContain('Document canary')
})

test('each disclosure toggle is independent across all 256 combinations',() => {
  const rows = sample()
  rows.find(r => r.type === 'document')!.link = 'https://fixture.invalid/approved'
  rows.find(r => r.type === 'segment')!.page = 42
  const c = catalog(rows)
  const flags = ['title','url','location','annotations','date','status','tags','instructions'] as const
  for (let mask=0;mask<256;mask++) {
    const options:Options = { ...base }
    flags.forEach((name,bit) => { options[name] = Boolean(mask & (1 << bit)) })
    const output = plan(c,[key(3)],[],options)
    const doc = JSON.parse(output.text).documents[0]
    const item = doc.highlights[0]
    const fields = [doc.title,doc.url,item.passages[0].page,item.annotations,item.created,
      item.status,item.tag,item.studyInstruction]
    const actual = fields.reduce((bits,n,i) => bits | (n === undefined ? 0 : 1<<i),0)
    expect(actual).toBe(mask)
    expect(output.text).not.toMatch(/Document canary|Tutor|00000000-/)
  }
})

test('full-text scope never adds unselected documents or notes',() => {
  const rows = sample()
  const source = rows.find(r => r.type === 'document')!
  const note = rows.filter(r => r.type === 'note').find(n => !n.highlight)!
  const snapshot = rows.find(r => r.type === 'snapshot')!
  rows.push({ ...source,id:key(15),identity:'b'.repeat(64),title:'Unrelated title' },
    { ...note, id:key(16),document:key(15),text:'Unrelated note' },
    { ...snapshot,id:key(17),document:key(15),blocks:[{kind:'heading',text:'Unrelated body'}] })
  const c = catalog(rows)
  for (const format of ['json','markdown','ai'] as const) {
    const result = plan(c,[key(3)],[],{ ...base,format,scope:'full',title:true,annotations:true })
    expect(result.text).not.toMatch(/Unrelated|Document canary/)
    expect(result.text).toContain('Private canary')
  }
})
