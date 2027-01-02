import { z } from 'zod'
import { transaction } from '../library/database'
import { allowed, allSites, commands, defaults, excludeMatches, files, isReader, isView, popupSender,
  pattern, policySchema, type Policy, type Command } from './policy'
import { notice, panel, panelRequest, inline, signal } from './reading'
import { library, libraryRequest } from './library'
import { forget, missing, updates } from '../reading/session'
import { Sessions } from './session'
import { setSingleKey, singleKey } from './preferences'
import { hasFileAccess, localPdfUrl } from '../pdf/reopen'

const root = chrome.runtime.getURL('').slice(0, -1)
const pdfOpen = z.strictObject({op:z.enum(['reopenLocalPdf','reopenWebPdf']),tab:z.int().nonnegative(),url:z.string().max(65536)})
const pdfTake = z.strictObject({op:z.literal('takeLocalPdf'),id:z.uuid()})
const pendingPdfs = new Map<string,{source:number,url:string,target:number,documentId?:string,automatic:boolean}>()

function isPdfSource(tab:chrome.tabs.Tab, url:string) {
  return !tab.incognito && tab.url === url && (!tab.pendingUrl || tab.pendingUrl === url)
}

async function reopenPdf({ op, tab, url }:z.infer<typeof pdfOpen>, automatic = false) {
  const web = op === 'reopenWebPdf'
  let documentId:string | undefined
  if (web) {
    const host = pattern(url)
    const state = await policy()
    if (!host || host === files || state.paused || state.excluded.includes(host)) return false
    if (automatic && (!state.autoPdf?.includes(new URL(url).origin) ||
        !allowed(state,url,await granted()))) return false
    const [frame] = await chrome.scripting.executeScript({
      target:{tabId:tab},world:'ISOLATED',func:() => document.contentType === 'application/pdf',
    })
    if (!frame?.result || frame.frameId !== 0 || !frame.documentId) return false
    documentId = frame.documentId
  } else if (!localPdfUrl(url) || !await hasFileAccess()) return false
  const [active] = await chrome.tabs.query({active:true,currentWindow:true})
  if (active?.id !== tab || !isPdfSource(active,url)) return false
  const id = crypto.randomUUID()
  const reader = await chrome.tabs.create({url:root+'/pdf.html#'+(web ? 'web=' : 'local=')+id,openerTabId:tab})
  if (reader.id == null) return false
  pendingPdfs.set(id,{source:tab,url,target:reader.id,documentId,automatic})
  setTimeout(() => pendingPdfs.delete(id),30000)
  return true
}

async function takePdf(id:string, sender:chrome.runtime.MessageSender) {
  const ticket = pendingPdfs.get(id)
  if (!ticket || ticket.target !== sender.tab?.id) return false
  pendingPdfs.delete(id)
  const web = !!ticket.documentId
  if (web !== sender.url?.includes('#web=')) return false
  if (!web && !await hasFileAccess()) return false
  const [source,target] = await Promise.all([chrome.tabs.get(ticket.source),chrome.tabs.get(ticket.target)])
  if (target.url !== sender.url || target.pendingUrl || !isPdfSource(source,ticket.url)) return false
  if (web) {
    const state = await policy()
    if (state.paused || state.excluded.includes(pattern(ticket.url)!)) return false
    if (ticket.automatic && (!state.autoPdf?.includes(new URL(ticket.url).origin) ||
        !allowed(state,ticket.url,await granted()))) return false
    return {tab:ticket.source,documentId:ticket.documentId}
  }
  return localPdfUrl(ticket.url) ?? false
}

const sessions = new Sessions()
let generation = 0
function invalidate() {
  generation++
  sessions.clear()
  forget()
  notice.postMessage('clear')
}
function access() {
  const start = generation
  return async (url: string) => allowed(await policy(), url, await granted()) && start === generation
}
async function syncTabs() {
  for (const tab of await chrome.tabs.query({ active: true })) {
    if (!tab.id || tab.incognito) continue
    try {
      await chrome.tabs.sendMessage(tab.id, { op: 'invalidate' }).catch(() => {})
      if (tab.url && /^(https|file):/.test(tab.url) && await access()(tab.url))
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['client.js'] })
    } catch { /* Restricted or navigating tab. */ }
  }
  // Refresh even if a denied page cannot send its own ready signal.
  notice.postMessage('refresh')
}

async function policy() {
  const value = await transaction<unknown>(['device'], 'readonly', (tx, done) => {
    const request = tx.objectStore('device').get('policy')
    request.onsuccess = () => done(request.result)
  })
  return policySchema.parse(value ?? defaults)
}

async function save(value: Policy) {
  const checked = policySchema.parse(value)
  await transaction(['device'], 'readwrite', (tx, done) => {
    tx.objectStore('device').put(checked, 'policy')
    done(undefined)
  })
}

async function granted() {
  const { origins = [] } = await chrome.permissions.getAll()
  const local = await chrome.extension.isAllowedFileSchemeAccess()
  return origins.filter(o => allSites.includes(o) ||
    (pattern(o) === o && (o !== files || local)))
}

async function reconcile() {
  const current = await chrome.scripting.getRegisteredContentScripts({ ids: ['access'] })
  if (current.length) await chrome.scripting.unregisterContentScripts({ ids: ['access'] })
  const state = await policy()
  const matches = await granted()
  if (!state.paused && matches.length) {
    await chrome.scripting.registerContentScripts([{
      id: 'access', js: ['client.js'], matches, excludeMatches: excludeMatches(state.excluded),
      allFrames: false, world: 'ISOLATED', persistAcrossSessions: false,
    }])
  }
}

async function control(command: Command) {
  if (command.op === 'singleKey') return singleKey()
  if (command.op === 'setSingleKey') {
    try { return await setSingleKey(command.value) }
    finally { await syncTabs() }
  }
  const state = await policy()
  switch (command.op) {
    case 'status': return { ...state, origins: await granted() }
    case 'autoPdf': {
      const sites = new Set(state.autoPdf)
      if (command.value) {
        const [tab] = await chrome.tabs.query({active:true,currentWindow:true})
        if (!tab?.url || tab.incognito || tab.pendingUrl || new URL(tab.url).origin !== command.origin ||
            !allowed(state,tab.url,await granted())) return false
        sites.add(command.origin)
      } else sites.delete(command.origin)
      await save({...state,autoPdf:[...sites]})
      return true
    }
    case 'pause': await save({ ...state, paused: command.value }); break
    case 'exclude': {
      const hosts = new Set(state.excluded)
      if (command.value) hosts.add(command.host)
      else hosts.delete(command.host)
      await save({ ...state, excluded: [...hosts],
        autoPdf:state.autoPdf?.filter(origin => !hosts.has(pattern(origin)!)) })
      break
    }
    case 'revoke':
      await chrome.permissions.remove({ origins: command.host === 'all' ? allSites : [command.host] })
      break
    case 'revokeGrants':
    case 'reset': {
      const { origins = [] } = await chrome.permissions.getAll()
      if (origins.length) await chrome.permissions.remove({ origins })
      if ((await chrome.permissions.getAll()).origins?.length) return false
      await save(command.op === 'reset' ? defaults : {...state,autoPdf:[]})
      break
    }
    case 'temporary': {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
      const host = pattern(tab?.url ?? '')
      if (!tab?.id || tab.incognito || !host || host === files ||
          state.paused || state.excluded.includes(host)) return false
      const [result] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => true })
      return result?.frameId === 0 && result.result === true
    }
  }
  await reconcile()
  await syncTabs()
  return true
}

const request = z.union([z.strictObject({ op: z.literal('begin') }),
  z.strictObject({ op: z.literal('verify'), token: z.uuid() })])

async function reader(message: unknown, sender: chrome.runtime.MessageSender) {
  const data = request.parse(message)
  const tabId = sender.tab!.id!
  const documentId = sender.documentId!
  const version = generation
  if (!allowed(await policy(), sender.url!, await granted())) return false
  // Chrome can retain the sender's original URL across history.pushState.
  // Bind the browser document to its live route in the isolated world.
  const [check] = await chrome.scripting.executeScript({
    target: { tabId, documentIds: [documentId] },
    func: () => ({ epoch: globalThis.yomiiroEpoch, url: location.href }),
  })
  const tab = await chrome.tabs.get(tabId)
  const live = check?.result
  if (!check || !live?.epoch || !tab.active || tab.incognito || tab.url !== live.url ||
      new URL(live.url).origin !== sender.origin || version !== generation || check.frameId !== 0 ||
      check.documentId !== documentId) return false
  return data.op === 'begin' ? sessions.issue(tabId, documentId, live.epoch)
    : sessions.consume(tabId, documentId, live.epoch, data.token)
}

// Serialize changes with authorization checks. Deny on any validation or API error.
let pending = Promise.resolve()
function queue(task: () => Promise<unknown>) {
  const work = pending.then(task)
  pending = work.then(() => {}, () => {})
  return work
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const pdf = pdfTake.safeParse(msg)
  if (pdf.success && sender.id === chrome.runtime.id && sender.origin === root &&
      (sender.url === root+'/pdf.html#local='+pdf.data.id || sender.url === root+'/pdf.html#web='+pdf.data.id) && sender.tab && !sender.tab.incognito &&
      sender.frameId === 0 && sender.documentLifecycle === 'active') {
    queue(() => takePdf(pdf.data.id,sender)).then(reply, () => reply(false))
    return true
  }
  if (sender.id === chrome.runtime.id &&
      (sender.url === root + '/library.html' || sender.url === root + '/library.html#import') &&
      sender.origin === root && sender.tab && !sender.tab.incognito && sender.frameId === 0 &&
      sender.documentLifecycle === 'active') {
    const request = libraryRequest.safeParse(msg)
    if (!request.success) return false
    const allow = access()
    queue(() => library(request.data,sender.tab!,allow)).then(reply,() => reply(false))
    return true
  }
  if (sender.id === chrome.runtime.id && sender.url === root + '/panel.html' &&
      sender.origin === root && !sender.tab?.incognito && (sender.frameId ?? 0) === 0) {
    const request = panelRequest.safeParse(msg)
    if (!request.success) return false
    const allow = access()
    queue(() => panel(request.data,allow)).then(reply, () => reply(false))
    return true
  }
  const popup = popupSender(sender, root)
  if (popup || isView(sender, root)) {
    const command = commands.safeParse(msg)
    const reopen = pdfOpen.safeParse(msg)
    if (!command.success && !(reopen.success && sender.url === root+'/access.html')) return false
    if (command.success && command.data.op !== 'status' && command.data.op !== 'temporary' && command.data.op !== 'singleKey') invalidate()
    queue(async () => {
      if (popup) {
        const contexts = await chrome.runtime.getContexts({ contextTypes: [chrome.runtime.ContextType.POPUP] })
        if (!contexts.some(c => !c.incognito && c.frameId === 0 &&
          c.documentUrl === sender.url && c.documentOrigin === root)) return false
      }
      return command.success ? control(command.data) : reopen.success && reopenPdf(reopen.data)
    }).then(reply, () => reply(false))
  } else if (sender.id === chrome.runtime.id && sender.tab && sender.frameId && msg?.op === 'ready') {
    notice.postMessage('refresh')
    reply(true)
  } else if (isReader(sender, chrome.runtime.id)) {
    const parsed = signal.safeParse(msg)
    const allow = access()
    queue(() => parsed.success ? inline(parsed.data,sender,allow) : reader(msg, sender)).then(reply, () => reply(false))
  } else return false
  return true
})
function refresh() { invalidate(); void queue(async () => { await reconcile(); await syncTabs() }).catch(() => {}) }
chrome.permissions.onRemoved.addListener(({origins}) => {
  if (origins?.length) void queue(async () => {
    const state = await policy()
    if (state.autoPdf?.length) await save({...state,autoPdf:state.autoPdf.filter(origin =>
      !origins.includes(pattern(origin)!) && !origins.includes('https://*/*'))})
  }).catch(() => {})
  refresh()
})
chrome.permissions.onAdded.addListener(refresh)
chrome.runtime.onStartup.addListener(refresh)
chrome.runtime.onInstalled.addListener(refresh)
chrome.tabs.onRemoved.addListener(id => sessions.clear(id))
chrome.tabs.onActivated.addListener(() => {
  invalidate()
  void queue(syncTabs).catch(() => {})
})
updates.onmessage = () => { missing.clear(); refresh() }
chrome.tabs.onUpdated.addListener((id, delta, tab) => {
  if (delta.status === 'complete' && tab.active && !tab.incognito && tab.url?.startsWith('https://')) {
    const url = tab.url
    void queue(async () => {
      if (!(await chrome.windows.get(tab.windowId)).focused) return
      return reopenPdf({op:'reopenWebPdf',tab:id,url},true)
    }).catch(() => {})
  }
  if (delta.url || delta.status === 'loading') {
    void chrome.tabs.sendMessage(id,{op:'clearChild'}).catch(() => {})
    sessions.clear(id)
    notice.postMessage('clear')
  }
})
