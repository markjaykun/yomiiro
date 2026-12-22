import { z } from 'zod'
import { conversation } from '../reading/conversation'

z.config({ jitless: true })

export const allSites = ['https://*/*']
export const files = 'file:///*'
export function pattern(url: string) {
  const parsed = URL.parse(url)
  if (parsed?.protocol === 'file:') return files
  // `host.` names the same site as `host`, so both share one pattern.
  const hostname = parsed?.hostname.replace(/\.$/, '')
  if (!parsed || parsed.username || parsed.password ||
      parsed.protocol !== 'https:' || !hostname ||
      hostname.endsWith('.') || hostname.includes('*')) return null
  return parsed.protocol + '//' + hostname + '/*'
}
// Chrome match patterns compare hosts literally, so cover the trailing-dot
// spelling of each exclusion as well.
// IP literals have no trailing-dot form, and Chrome rejects `[::1].`.
export const excludeMatches = (excluded: string[]) => excluded.flatMap(host =>
  /^https:\/\/(\[|[\d.]+\/)/.test(host) ? [host] : [host, host.replace(/\/\*$/, './*')])

const site = z.string().max(512).refine(value => pattern(value) === value)
// Earlier builds stored trailing-dot hosts verbatim. Normalize them on read
// and drop hosts such as `.` that no URL can reach any more.
const legacySite = z.string().max(512).refine(value => {
  const url = URL.parse(value)
  return url?.protocol === 'https:' && !url.hostname.includes('*') && value === 'https://' + url.hostname + '/*'
}).transform(value => pattern('https://' + URL.parse(value)!.hostname.replace(/\.+$/, '') + '/') ?? 'drop:')
const origin = z.string().max(512).refine(value => {
  const url = URL.parse(value)
  return url?.protocol === 'https:' && url.origin === value && !!pattern(value)
})
export const policySchema = z.strictObject({
  paused: z.boolean(),
  autoPdf:z.array(origin).max(1000).optional(),
  // Old profiles can contain HTTP exclusions. Drop them on read without
  // weakening validation for commands or the remaining HTTPS entries.
  excluded: z.array(z.union([site,legacySite,z.string().max(512).refine(value => {
    const url = URL.parse(value)
    return url?.protocol === 'http:' && value === 'http://' + url.hostname + '/*'
  })])).max(10000).transform(values => [...new Set(values.filter(value => value.startsWith('https:')))]),
})
export type Policy = z.infer<typeof policySchema>
export const defaults: Policy = { paused: false, excluded: [] }

export function readiness(policy: Policy, url: string, grants: string[]) {
  const host = pattern(url)
  if (policy.paused) return 'paused'
  if (host && policy.excluded.includes(host)) return 'excluded'
  const parsed = URL.parse(url)
  const hostname = parsed?.hostname.replace(/\.$/, '')
  if (!host || hostname === 'chromewebstore.google.com' ||
      (hostname === 'chrome.google.com' && /^\/webstore(?:\/|$)/.test(parsed!.pathname))) return 'unsupported'
  if (host === files && (parsed?.host || !/\.html?$/i.test(parsed?.pathname ?? ''))) return 'unsupported'
  if (conversation(url) === null) return 'unsupported'
  if (allowed(policy,url,grants)) return 'ready'
  return host === files ? 'local' : 'ungranted'
}

export function allowed(policy: Policy, url: string, grants: string[]) {
  const host = pattern(url)
  if (!host || policy.paused || policy.excluded.includes(host)) return false
  return grants.includes(host) || (host !== files && allSites.some(
    grant => grants.includes(grant) && grant.startsWith(new URL(url).protocol),
  ))
}

const empty = (name: 'status' | 'temporary' | 'reset' | 'revokeGrants' | 'singleKey') => z.strictObject({ op: z.literal(name) })
export const commands = z.union([
  z.strictObject({op:z.literal('autoPdf'),origin,value:z.boolean()}),
  empty('status'), empty('temporary'), empty('reset'), empty('revokeGrants'),
  empty('singleKey'), z.strictObject({ op: z.literal('setSingleKey'), value: z.boolean() }),
  z.strictObject({ op: z.literal('pause'), value: z.boolean() }),
  z.strictObject({ op: z.literal('exclude'), host: site, value: z.boolean() }),
  z.strictObject({ op: z.literal('revoke'), host: z.union([site, z.literal('all')]) }),
])
export type Command = z.infer<typeof commands>

// A toolbar popup has no tab, frame or lifecycle metadata on Chrome 158/159.
export function popupSender(sender: chrome.runtime.MessageSender, root: string) {
  return sender.id === chrome.runtime.id && sender.origin === root &&
    sender.url === root + '/access.html' && sender.tab === undefined &&
    sender.frameId === undefined && sender.documentLifecycle === undefined
}

export function isView(sender: chrome.runtime.MessageSender, root: string) {
  return sender.id === chrome.runtime.id && sender.frameId === 0 &&
    sender.documentLifecycle === 'active' && !sender.tab?.incognito &&
    sender.origin === root && [root + '/access.html', root + '/recovery.html'].includes(sender.url ?? '')
}

export function isReader(sender: chrome.runtime.MessageSender, id: string) {
  const url = sender.url && URL.parse(sender.url)
  return Boolean(sender.id === id && sender.tab?.id != null && !sender.tab.incognito &&
    sender.documentId && sender.documentLifecycle === 'active' && sender.frameId === 0 &&
    url && pattern(url.href) && (sender.origin === url.origin || (url.protocol === 'file:' && sender.origin === 'file://')))
}
