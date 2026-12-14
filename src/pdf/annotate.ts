import { cards, cardState } from '../panel/cards'
import { button, row, t } from '../panel/ui'
import { candidates, digest, pinSelection } from '../reading/anchors'
import { forget, session, updates, type Frame } from '../reading/session'
import { rangeAt, scan, selected } from '../reading/surface'
import type { Action } from '../reading/protocol'

export async function annotate(text:HTMLElement, hash:string, page:number, signal:AbortSignal, report:(s:string)=>void) {
  const aside = document.querySelector('aside')!
  const binding = crypto.randomUUID()
  const sheet = new CSSStyleSheet()
  document.adoptedStyleSheets = [sheet]
  signal.onabort = () => {
    CSS.highlights.clear()
    aside.replaceChildren()
    updates.onmessage = null
    forget()
  }
  const frame:Frame = {
    identity:await digest('pdf:'+hash),page,binding,documentBinding:binding,kind:'pdf',url:location.href,
    check:async () => signal.throwIfAborted(),
    async ask(task) {
      signal.throwIfAborted()
      const blocks = () => scan(undefined,text)
      switch (task.op) {
        case 'selection': {
          const runs = blocks()
          return pinSelection(runs,selected(runs))
        }
        case 'locate': {
          const runs = blocks()
          if ((text.textContent?.length ?? 0)*task.probes.length > 8_000_000) return task.probes.map(() => null)
          return Promise.all(task.probes.map(probe => candidates(runs,task.nonce,probe)))
        }
        case 'jump': {
          const range = rangeAt(blocks(),task.start,task.end)
          range?.startContainer.parentElement?.scrollIntoView({block:'center'})
          return !!range
        }
        case 'render': {
          CSS.highlights.clear()
          const runs = task.marks.length ? blocks() : []
          sheet.replaceSync(task.marks.map(({start,end,color},i) => {
            const range = rangeAt(runs,start,end)
            if (!range || !/^#[a-f0-9]{6}$/i.test(color)) return ''
            CSS.highlights.set('pdf'+i,new Highlight(range))
            return '::highlight(pdf'+i+'){background-color:'+color+';color:black;text-decoration:underline}'
          }).join(''))
          return true
        }
        default: return false
      }
    },
  }
  signal.throwIfAborted()
  let busy = false
  const state = cardState()
  async function draw() {
    const current = await session(frame)
    const view = await current.render()
    signal.throwIfAborted()
    async function save(action:Action) {
      if (busy || signal.aborted) return
      busy = true
      try {
        const result = await current.run(action)
        if (action.op === 'capture' && typeof result === 'object' && result && 'confirmation' in result &&
            typeof result.confirmation === 'string') {
          if (!confirm(t('Replace passages and move their notes to the document?',
            'ハイライトを置き換え、メモを文書に移しますか？'))) return
          await current.run({...action,confirmation:result.confirmation})
        } else if (result !== true) throw Error()
        let target:string | undefined
        if (action.op === 'note' || (action.op === 'delete' && state.note?.key === action.id)) {
          target = 'note-' + state.note?.key
          state.note = undefined
        }
        await draw()
        if (target) document.getElementById(target)?.focus()
        report(t('Updated locally','更新しました'))
      } catch {
        if (!signal.aborted) report(t('Check selection, page or library size.','選択範囲、ページ、容量を確認してください。'))
      } finally { busy = false }
    }
    const controls = row()
    for (const tag of current.palette) {
      const swatch = button(tag.name,() => save({op:'capture',tag:tag.id}),tag.color)
      swatch.onmousedown = event => event.preventDefault()
      controls.append(swatch)
    }
    if (view.undo) controls.append(button(t('Undo','元に戻す'),() => save({op:'undo'})))
    aside.replaceChildren(controls,cards(view,save,report,state))
  }
  updates.onmessage = () => {
    forget()
    void draw().catch(() => { if (!signal.aborted) aside.replaceChildren() })
  }
  await draw()
}
