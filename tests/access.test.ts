import { expect, test } from 'vitest'
import { allSites, allowed, commands, defaults, excludeMatches, files, isReader, pattern, policySchema, readiness } from '../src/access/policy'

test('popup readiness distinguishes consent, exclusions and unsupported destinations', () => {
  const url = 'https://example.invalid:8443/private'
  const excluded = ['https://example.invalid/*']
  expect(readiness({paused:true,excluded},url,allSites)).toBe('paused')
  expect(readiness({paused:false,excluded},url,allSites)).toBe('excluded')
  expect(readiness(defaults,url,[])).toBe('ungranted')
  expect(readiness(defaults,url,excluded)).toBe('ready')
  expect(readiness(defaults,'file:///synthetic.html',[])).toBe('local')
  expect(readiness(defaults,'file:///synthetic.html',[files])).toBe('ready')
  expect(readiness(defaults,'chrome://extensions/',allSites)).toBe('unsupported')
  expect(readiness(defaults,'https://chromewebstore.google.com/',allSites)).toBe('unsupported')
})

test('popup readiness rejects chat home pages even when the host is granted', () => {
  const grant = ['https://chatgpt.com/*']
  expect(readiness(defaults,'https://chatgpt.com/',grant)).toBe('unsupported')
  expect(readiness(defaults,'https://chatgpt.com/c/synthetic',grant)).toBe('ready')
})

test('exclusion and pause win over remembered and broad site grants', () => {
  const url = 'https://a.invalid:8888/private?q=hidden'
  const host = 'https://a.invalid/*'
  expect(pattern(url)).toBe(host)
  expect(allowed(defaults, url, [])).toBe(false)
  expect(allowed(defaults, url, [host])).toBe(true)
  expect(allowed(defaults, url, allSites)).toBe(true)
  expect(allowed({ ...defaults, excluded: [host] }, url, allSites)).toBe(false)
  expect(allowed({ ...defaults, paused: true }, url, [host])).toBe(false)
  expect(allowed(defaults, 'https://other.invalid/', [host])).toBe(false)
  expect(allowed(defaults, 'file:///local.html', allSites)).toBe(false)
  expect(allowed(defaults, 'file:///local.html', [files])).toBe(true)
  expect(allowed(defaults, 'chrome://settings', allSites)).toBe(false)
})

test('reject forged commands and untrusted senders', () => {
  for (const attack of [
    { op: 'status', tabId: 2 }, { op: 'export' }, { op: 'replace', rows: [] },
    { op: 'exclude', host: 'https://*/*', value: false }, { op: 'pause', value: 'false' },
  ]) expect(commands.safeParse(attack).success).toBe(false)
  const base = { id: 'own', tab: { id: 3, incognito: false }, documentId: 'one',
    documentLifecycle: 'active', frameId: 0, url: 'https://a.invalid/', origin: 'https://a.invalid' }
  const check = (other: object) => isReader({ ...base, ...other } as chrome.runtime.MessageSender, 'own')
  expect(check({})).toBe(true)
  for (const override of [{ frameId: 1 }, { id: 'other' }, { documentId: undefined },
    { tab: { id: 1, incognito: true } }, { origin: 'null' }, { documentLifecycle: 'cached' }]) {
    expect(check(override)).toBe(false)
  }
})

import { Sessions } from '../src/access/session'

test('handles are single use, bound to document and route and lost on restart', () => {
  const sessions = new Sessions()
  const issue = () => sessions.issue(3, 'one', 'A')
  const token = issue()
  expect(sessions.consume(3, 'one', 'A', token)).toBe(true)
  expect(sessions.consume(3, 'one', 'A', token)).toBe(false)
  expect(sessions.consume(3, 'two', 'A', issue())).toBe(false)
  expect(sessions.consume(3, 'one', 'B', issue())).toBe(false)
  expect(new Sessions().consume(3, 'one', 'A', issue())).toBe(false)
})

test('retire HTTP grants while retaining earlier HTTPS exclusions', () => {
  const old = 'http://a.invalid/*'
  const current = 'https://a.invalid/*'
  expect(pattern(old)).toBeNull()
  expect(allowed(defaults,old,[old])).toBe(false)
  expect(allSites).toEqual(['https://*/*'])
  expect(commands.safeParse({op:'exclude',host:old,value:true}).success).toBe(false)
  expect(policySchema.parse({paused:true,excluded:[old,current]})).toEqual({paused:true,excluded:[current]})
})

test('a trailing-dot hostname cannot sidestep an exclusion', () => {
  const host = 'https://a.example/*'
  expect(pattern('https://a.example./x')).toBe(host)
  expect(pattern('https://a.example../x')).toBeNull()
  expect(pattern('https://./x')).toBeNull()
  expect(allowed({paused:false,excluded:[host]},'https://a.example./x',['https://*/*'])).toBe(false)
  expect(allowed({paused:false,excluded:[host]},'https://a.example/x',['https://*/*'])).toBe(false)
  expect(commands.safeParse({op:'exclude',host:'https://a.example./*',value:true}).success).toBe(false)
  expect(policySchema.parse({paused:false,excluded:['https://a.example./*',host]})).toEqual({paused:false,excluded:[host]})
  expect(excludeMatches([host])).toEqual([host,'https://a.example./*'])
  expect(excludeMatches(['https://[::1]/*','https://10.0.0.1/*'])).toEqual(['https://[::1]/*','https://10.0.0.1/*'])
  expect(policySchema.parse({paused:false,excluded:['https://a.example../*','https://./*','https://b.example../*']}))
    .toEqual({paused:false,excluded:['https://a.example/*','https://b.example/*']})
})
