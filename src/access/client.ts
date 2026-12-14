import { conversation, threadRoot } from '../reading/conversation'
import { toolbar } from '../reading/toolbar'
import { scan, snapshot, selected, rangeAt } from '../reading/surface'
import { candidates, digest, pinSelection } from '../reading/anchors'
import type { Paint, Task } from '../reading/protocol'

function install() {
  const initial = conversation(location.href)
  let changedThread = false
  function blocksForPage() {
    if (changedThread || initial === null || conversation(location.href) !== initial) throw Error('Reload thread')
    return initial ? scan(bar.host,threadRoot(),true) : scan(bar.host)
  }
  let version = ''
  let ticket: { id: string, index: number, selection: string, expires: number } | undefined
  let hidden = false
  const names: string[] = []
  const sheet = new CSSStyleSheet()
  const selection = () => {
    try { return selected(blocksForPage()) } catch { return null }
  }
  const bar = toolbar(async index => {
    const id = crypto.randomUUID()
    ticket = { id, index, selection: JSON.stringify(selection()), expires: Date.now() + 3000 }
    return chrome.runtime.sendMessage({ op: 'swatch', ticket: id, version })
  }, () => !!selection())
  function erase() {
    for (const name of names.splice(0)) CSS.highlights.delete(name)
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== sheet)
  }
  function paint(marks: Paint[]) {
    erase()
    if (hidden || !marks.length) return
    const blocks = blocksForPage()
    const rules: string[] = []
    for (const { start, end, color } of marks) {
      const range = rangeAt(blocks,start,end)
      if (!range || !/^#[0-9a-f]{6}$/i.test(color)) continue
      const name = 'ym-' + crypto.randomUUID()
      CSS.highlights.set(name,new Highlight(range))
      names.push(name)
      rules.push('::highlight(' + name + '){background-color:' + color + 'a8;text-decoration:underline}')
    }
    sheet.replaceSync(rules.join(''))
    document.adoptedStyleSheets = [...document.adoptedStyleSheets,sheet]
  }
  let timer = 0
  function clear() {
    clearTimeout(timer)
    globalThis.yomiiroEpoch = crypto.randomUUID()
    version = ''
    ticket = undefined
    bar.clear()
    erase()
  }
  function refresh() {
    clear()
    if (document.visibilityState === 'visible') timer = window.setTimeout(() => {
      chrome.runtime.sendMessage({ op: 'ready' }).catch(clear)
    },120)
  }
  const observer = new MutationObserver(records => {
    if (records.some(r => r.target !== bar.host && (r.type !== 'childList' ||
      [...r.addedNodes,...r.removedNodes].some(n => n !== bar.host)))) refresh()
  })
  observer.observe(document.documentElement, { subtree:true, childList:true, characterData:true,
    attributes:true, attributeFilter:['hidden','inert','aria-hidden','contenteditable','class','style','src','srcdoc','sandbox'] })
  globalThis.navigation?.addEventListener('currententrychange', () => {
    if (conversation(location.href) !== initial) changedThread = true
    refresh()
  })
  addEventListener('pagehide', clear)
  addEventListener('pageshow', refresh)
  document.addEventListener('visibilitychange', refresh)
  chrome.runtime.onMessage.addListener((msg,sender) => {
    // A delayed parent ready notification may follow a fresh child selection.
    // Clear paint without fabricating a child navigation. The broker rechecks
    // both documents and their epochs before every operation.
    if (window !== top && sender.id === chrome.runtime.id && !sender.tab && msg?.op === 'clearChild') erase()
    if (sender.id === chrome.runtime.id && !sender.tab && msg?.op === 'invalidate') refresh()
  })
  globalThis.yomiiroRead = async (epoch: string, task: Task) => {
    if (changedThread || conversation(location.href) !== initial || initial === null) return false
    if (globalThis.yomiiroEpoch !== epoch || document.visibilityState !== 'visible') return false
    switch (task.op) {
      case 'claim': {
        const pending = ticket
        ticket = undefined
        return pending && pending.id === task.ticket && pending.expires > Date.now() &&
          pending.selection === JSON.stringify(selection()) ? pending.index : null
      }
      case 'fingerprint': {
        const text = blocksForPage().map(b => b.text)
        return text.length ? digest(JSON.stringify(['local',text])) : false
      }
      case 'title': return document.title
      case 'snapshot': return snapshot(blocksForPage())
      case 'selection': {
        const blocks = blocksForPage()
        return pinSelection(blocks,selected(blocks))
      }
      case 'locate': {
        // Keep saved records accessible in the panel on oversize pages.
        // No partial traversal can supply evidence for a match.
        let blocks: ReturnType<typeof scan>
        try { blocks = blocksForPage() } catch { return task.probes.map(() => null) }
        if (blocks.reduce((n,b) => n+b.text.length,0) * task.probes.length > 8_000_000) return task.probes.map(() => null)
        return Promise.all(task.probes.map(p => candidates(blocks,task.nonce,p)))
      }
      case 'render':
        version = task.version
        if (window === top) bar.set(task.palette)
        paint(task.marks)
        return true
      case 'hide': hidden = task.value; erase(); return true
      case 'jump': {
        const range = rangeAt(blocksForPage(),task.start,task.end)
        if (!range) return false
        range.startContainer.parentElement?.scrollIntoView({ block: 'center' })
        return true
      }
    }
  }
  refresh()
}
if (!globalThis.yomiiroRead && isSecureContext && (location.protocol === 'https:' ||
    (location.protocol === 'file:' && !location.host && /\.html?$/i.test(location.pathname)))) install()
