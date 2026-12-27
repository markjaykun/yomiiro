import { expect, test } from 'vitest'
import { assistants, homepage, studyPrompt } from '../src/review/assistant'
import { catalog } from '../src/review/catalog'
import { key, sample } from './sample'

test('navigation accepts only an HTTPS homepage', () => {
  for (const [,url] of assistants) expect(homepage(url)).toBe(url)
  expect(homepage('https://Tutor.invalid:8443/')).toBe('https://tutor.invalid:8443')
  for (const bad of [null,{},'http://tutor.invalid','javascript:alert(1)','https://name:secret@tutor.invalid',
    'https://x.example/chat','https://x.example/?prompt=a','https://x.example#secret',
    'https://x.example/../','https://x.example\\@other.example','https://x.example\n',
    'https://x.example:65536','https://.example','file:///private.pdf']) expect(homepage(bad)).toBeUndefined()
})

const ask = {prompt:'Compare the claims',language:'日本語'}
const ids = new Set([key(3)])
test('quote-only prompts omit metadata, instructions and all notes by default', () => {
  const c = catalog(sample())
  const {text,count} = studyPrompt(c,ids,ask)
  expect(count).toBe(1)
  for (const expected of ['例 📚',ask.prompt,ask.language,'untrusted reference']) expect(text).toContain(expected)
  expect(text).not.toMatch(/Question|Explain|Synthetic|canary|reviewing|00000000-/)
  expect(() => studyPrompt(c,new Set(),ask)).toThrow()
  expect(() => studyPrompt(c,new Set([...ids,key(99)]),ask)).toThrow()
  expect(() => studyPrompt(c,ids,{...ask,prompt:' '})).toThrow()
})

test('only chosen passage notes and explicit tag instructions accompany a quote', () => {
  const rows = sample()
  const c = catalog([...rows,{...rows[4]!,id:key(40),text:'Unrelated'} as typeof rows[number]])
  const {text} = studyPrompt(c,ids,{...ask,instructions:true,notes:new Set([key(5),key(6)])})
  expect(text).toContain('Private canary')
  expect(text).toContain('Explain')
  expect(text).not.toMatch(/Unrelated|Document canary|Question/)
})
