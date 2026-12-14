import { embedded } from './embedded'
import { takeJump } from './library'
import { z } from 'zod'
import { requireValid } from '../library/records'
import { digest } from '../reading/anchors'
import { action, session, type Frame } from '../reading/session'
import type { Task } from '../reading/protocol'
import { singleKey } from './preferences'

export const panelRequest = z.strictObject({
  op: z.literal('panel'), child:z.union([z.literal('open'),z.hash('sha256')]).optional(), windowId: z.int().positive(), version: z.hash('sha256').optional(), action: action.optional(),
})
export const signal = z.union([
  z.strictObject({ op: z.literal('ready') }),
  z.strictObject({ op: z.literal('swatch'), version: z.hash('sha256'), ticket: z.uuid(), bare: z.boolean().optional() }),
])
type Access = (url: string) => Promise<boolean>
async function connect(tabId: number, allow: Access, expected?: string): Promise<Frame> {
  const tab = await chrome.tabs.get(tabId)
  const url = tab.url
  requireValid(tab.active && !tab.incognito && url && /^(https|file):/.test(url) && await allow(url))
  async function inspect() {
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [0] },
      func: () => ({ epoch: globalThis.yomiiroEpoch, url: location.href, visible: !document.hidden }),
    })
    requireValid(frame?.documentId && frame.result?.epoch && frame.result.visible && frame.result.url === url)
    return { id: frame.documentId, epoch: frame.result.epoch }
  }
  const { id, epoch } = await inspect()
  requireValid(!expected || id === expected)
  const check = async () => {
    const now = await inspect()
    const current = await chrome.tabs.get(tabId)
    requireValid(now.id === id && now.epoch === epoch && current.active && current.url === url && await allow(url))
  }
  async function ask(task: Task) {
    await check()
    const [answer] = await chrome.scripting.executeScript({
      target: { tabId, documentIds: [id] },
      func: async (nonce, request) => globalThis.yomiiroRead?.(nonce,request),
      args: [epoch,task] as [string, Task],
    })
    requireValid(answer && answer.documentId === id && answer.frameId === 0)
    return answer.result
  }
  const local = url.startsWith('file:')
  // A file can copy another file's visible text but not its path. Bind the
  // page fingerprint to the broker-observed path so copies stay separate.
  const identity = local ? await digest(JSON.stringify(['local',new URL(url).pathname,
    z.hash('sha256').parse(await ask({op:'fingerprint'}))])) : undefined
  return { url, identity, kind:local ? 'local' : undefined, check, ask,
    binding:JSON.stringify([tabId,id,epoch]), documentBinding:JSON.stringify([tabId,id,url]) }
}
export const notice = new BroadcastChannel('reading-view')
export async function panel(data: z.infer<typeof panelRequest>, allow: Access) {
  const [tab] = await chrome.tabs.query({ windowId: data.windowId, active: true })
  requireValid(tab?.id)
  const top = await connect(tab.id, allow)
  const frame = data.child ? await embedded(tab.id,top,allow,data.child) : top
  const current = await session(frame,await singleKey())
  if (!data.action) return current.render()
  requireValid(current.version === data.version)
  const result = await current.run(data.action)
  if (result === true) {
    await (await session(frame,await singleKey())).render()
    notice.postMessage('refresh')
  }
  return result
}

export async function inline(data: z.infer<typeof signal>, sender: chrome.runtime.MessageSender, allow: Access) {
  if (data.op === 'ready') await chrome.tabs.sendMessage(sender.tab!.id!,{op:'clearChild'}).catch(() => {})
  const frame = await connect(sender.tab!.id!, allow, sender.documentId)
  requireValid(frame.kind === 'local' || new URL(frame.url).origin === sender.origin)
  const keys = await singleKey()
  const current = await session(frame,keys)
  if (data.op === 'swatch') {
    requireValid(data.version === current.version && (!data.bare || keys))
    const index = await frame.ask({ op:'claim', ticket:data.ticket })
    requireValid(typeof index === 'number' && Number.isInteger(index))
    const tag = current.palette[index]
    requireValid(tag)
    const result = await current.run({ op:'capture', tag:tag.id })
    if (result !== true) return 'overlap'
    await (await session(frame,keys)).render()
  } else {
    await current.render()
    const id = takeJump(sender.tab!.id!,current.identity)
    if (id) await current.run({op:'jump',id}).catch(() => false)
  }
  notice.postMessage('refresh')
  return true
}
