import { cards, cardState } from '../panel/cards'
import { button, el, row, t } from '../panel/ui'
import { candidates, digest, pinSelection } from '../reading/anchors'
import { forget, session, updates, type Frame } from '../reading/session'
import { rangeAt, scan, selected } from '../reading/surface'
import type { Action } from '../reading/protocol'

export type PdfAnnotation = {
  setCaptureVisible(visible:boolean): void
  refresh(): Promise<void>
}

export async function annotate(
  text:HTMLElement, hash:string, page:number, signal:AbortSignal,
  report:(s:string)=>void, initialCaptureVisible = true,
): Promise<PdfAnnotation> {
  const aside = document.querySelector('aside')!
  const binding = crypto.randomUUID()
  const sheet = new CSSStyleSheet()
  document.adoptedStyleSheets = [sheet]
  let captureVisible = initialCaptureVisible
  let capturePanel:HTMLElement | undefined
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
    async function save(action:Action, trigger?:HTMLElement) {
      if (busy || signal.aborted) return
      busy = true
      trigger?.setAttribute('aria-busy','true')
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
        if (action.op === 'capture') {
          const tag = current.palette.find(item => item.id === action.tag)
          report(tag ? t(`Saved as ${tag.name}.`,`${tag.name} として保存しました。`) : t('Updated locally','更新しました'))
        } else {
          report(t('Updated locally','更新しました'))
        }
      } catch {
        if (!signal.aborted) report(t('Couldn’t save. Your changes weren’t applied.','保存できませんでした。変更は適用されていません。'))
      } finally {
        trigger?.removeAttribute('aria-busy')
        busy = false
      }
    }
    const panel = el('section')
    panel.id = 'capture-panel'
    panel.hidden = !captureVisible
    panel.append(el('p',t('Select text to save a highlight.','文章を選択してハイライトを保存できます。')))
    const palette = el('div')
    palette.className = 'palette'
    for (const tag of current.palette) {
      const swatch = button(tag.name,() => void save({op:'capture',tag:tag.id},swatch),tag.color)
      swatch.type = 'button'
      swatch.onmousedown = event => event.preventDefault()
      palette.append(swatch)
    }
    panel.append(palette)
    if (view.undo) {
      const undo = button(t('Undo','元に戻す'),() => void save({op:'undo'},undo))
      undo.type = 'button'
      panel.append(row(undo))
    }
    capturePanel = panel
    aside.replaceChildren(panel,cards(view,action => save(action),report,state))
  }
  updates.onmessage = () => {
    forget()
    void draw().catch(() => {
      if (!signal.aborted) report(t('Couldn’t save. Your changes weren’t applied.','保存できませんでした。変更は適用されていません。'))
    })
  }
  await draw()
  return {
    setCaptureVisible(visible:boolean) {
      captureVisible = visible
      if (capturePanel) capturePanel.hidden = !visible
    },
    async refresh() {
      if (signal.aborted) return
      if (capturePanel) capturePanel.inert = true
      await draw()
    },
  }
}
