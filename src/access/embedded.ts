import { requireValid } from '../library/records'
import { digest } from '../reading/anchors'
import { conversation } from '../reading/conversation'
import type { Frame } from '../reading/session'

// The panel opts into one direct child of this exact top document.
export async function embedded(tabId:number, parent:Frame, allow:(url:string)=>Promise<boolean>, token:string):Promise<Frame> {
  requireValid(parent.url.startsWith('https://') && conversation(parent.url) !== null)
  async function inspect() {
    await parent.check()
    const [top] = await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},func:() => {
      const list = document.querySelectorAll('iframe,frame')
      const child = list[0]
      if (list.length !== 1 || !(child instanceof HTMLIFrameElement) ||
          child.hasAttribute('sandbox') || child.hasAttribute('srcdoc') ||
          !child.checkVisibility({opacityProperty:true,visibilityProperty:true}) ||
          !child.offsetWidth || !child.offsetHeight) return
      return child.src
    }})
    const url = top?.result
    requireValid(url && url.startsWith('https://') && await allow(url))
    // No reading code runs in other frames. Check browser document identity
    // and the live direct relationship before injecting into the selected one.
    const frames = await chrome.scripting.executeScript({target:{tabId,allFrames:true},func:() =>
      window !== window.top && window.parent === window.top && self.origin === location.origin &&
      !document.hidden ? {url:location.href,epoch:globalThis.yomiiroEpoch} : null })
    const matches = frames.filter(f => f.result?.url === url)
    const child = matches[0]
    requireValid(matches.length === 1 && child?.documentId && child.frameId)
    return {url,id:child.documentId,epoch:child.result?.epoch}
  }
  let child = await inspect()
  const keyFor = (id:string,url:string) => digest(JSON.stringify([parent.documentBinding,id,url]))
  const key = await keyFor(child.id,child.url)
  requireValid(token === 'open' || token === key)
  if (!child.epoch) {
    await chrome.scripting.executeScript({target:{tabId,documentIds:[child.id]},files:['client.js']})
    child = await inspect()
  }
  const {id,url,epoch} = child
  requireValid(epoch && key === await keyFor(id,url))
  async function check() {
    const now = await inspect()
    requireValid(now.id === id && now.url === url && now.epoch === epoch)
  }
  return {url,embedded:key,binding:JSON.stringify([parent.binding,key,epoch]),documentBinding:key,check,
    identity:await digest(JSON.stringify(['frame',conversation(parent.url) ?? parent.url,url])),
    async ask(task) {
      await check()
      const [answer] = await chrome.scripting.executeScript({target:{tabId,documentIds:[id]},
        func:(e,request) => globalThis.yomiiroRead?.(e,request),args:[epoch,task] as [string,typeof task]})
      requireValid(answer?.documentId === id)
      return answer.result
    }}
}
