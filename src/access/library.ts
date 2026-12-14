import { conversation } from '../reading/conversation'
import { z } from 'zod'
import { read } from '../library/database'
import { digest } from '../reading/anchors'
import { missing } from '../reading/session'

export const libraryRequest = z.union([
  z.strictObject({ op:z.literal('state') }),
  z.strictObject({ op:z.literal('visit'), id:z.uuid() }),
])
let jump: { tab:number, id:string, identity:string, expires:number } | undefined
export function takeJump(tab:number,identity:string) {
  if (!jump || jump.tab !== tab) return
  const pending = jump
  jump = undefined
  if (identity === pending.identity && pending.expires > Date.now()) return pending.id
}

export async function library(data:z.infer<typeof libraryRequest>, tab:chrome.tabs.Tab, allow:(url:string)=>Promise<boolean>) {
  if (data.op === 'state') {
    const opener = tab.openerTabId && await chrome.tabs.get(tab.openerTabId).catch(() => undefined)
    const origin = opener && opener.url && !opener.incognito && await allow(opener.url)
      ? await digest(conversation(opener.url) ?? opener.url) : undefined
    return { missing:[...missing], origin }
  }
  const { rows } = await read()
  const mark = rows.find(r => r.type === 'highlight' && r.id === data.id)
  if (mark?.type !== 'highlight') return false
  const doc = rows.find(r => r.type === 'document' && r.id === mark.document)
  if (doc?.type !== 'document') return false
  for (const candidate of await chrome.tabs.query({ windowId:tab.windowId })) {
    if (!candidate.id || candidate.incognito || !candidate.url?.startsWith('https://') ||
        await digest(conversation(candidate.url) ?? candidate.url) !== doc.identity || !await allow(candidate.url)) continue
    jump = { tab:candidate.id,id:data.id,identity:doc.identity,expires:Date.now()+5000 }
    await chrome.tabs.update(candidate.id,{active:true})
    return true
  }
  return false
}
