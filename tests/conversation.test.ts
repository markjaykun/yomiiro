import { expect, test } from 'vitest'
import { conversation } from '../src/reading/conversation'

test('only stable conversation routes share a thread across tracking parameters', () => {
  for (const path of ['chatgpt.com/c','chatgpt.com/g/g-test/c','claude.ai/chat','gemini.google.com/app','gemini.google.com/u/1/app']) {
    const base = 'https://' + path
    expect(conversation(base+'/a-1/?q=secret#x')).toBe(base+'/a-1')
    expect(conversation(base+'/b')).not.toBe(conversation(base+'/a-1'))
    expect(conversation(base)).toBeNull()
  }
  expect(conversation('https://chatgpt.com.invalid/c/a')).toBeUndefined()
})
