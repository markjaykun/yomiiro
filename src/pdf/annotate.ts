import { t } from '../copy'
import { singleKey } from '../access/preferences'
import { notice } from '../access/reading'
import { cards, cardState, studyActions } from '../panel/cards'
import { button } from '../panel/ui'
import { position } from './position'
import { candidates, pinSelection } from '../reading/anchors'
import { forget, session, updates, type Frame } from '../reading/session'
import type { Action } from '../reading/protocol'
import { toolbar } from '../reading/toolbar'
import type { textLayer } from './text-layer'

export type PdfAnnotation = {
  clear(): void
}

export async function annotate(
  layer:ReturnType<typeof textLayer>, mount:HTMLElement, identity:string, page:number, signal:AbortSignal,
  report:(s:string)=>void, enabled:()=>boolean,
): Promise<PdfAnnotation> {
  const study = document.getElementById('study-actions')!
  const capture = document.getElementById('capture')!
  const passages = document.getElementById('passage-cards')!
  const binding = crypto.randomUUID()
  let current:Awaited<ReturnType<typeof session>> | undefined
  let shortcuts:boolean | undefined
  let busy = false
  let captureSignature:string | undefined
  const {blocks,legacyBlocks} = layer
  const units = blocks.reduce((n,b) => n+b.text.length,0)
  const bar = toolbar(async (index,bare) => {
    const tag = current?.palette[index]
    if (!tag || !await save({op:'capture',tag:tag.id},true,bare)) return false
    if (!signal.aborted) getSelection()?.removeAllRanges()
    return true
  }, range => {
    if (!enabled() || document.hidden) return null
    const span = layer.select(range)
    if (span) return JSON.stringify(span)
    if (!range && layer.hasSelection()) report(t('pdfSelectOneLine'))
    return null
  },{signal,mount,failure:t('pdfHighlightNotSaved'),showTitle:true,avoid:document.getElementById('toolbar')!})
  signal.onabort = () => {
    document.querySelector('dialog')?.close()
    study.hidden = true
    study.replaceChildren()
    capture.replaceChildren()
    passages.replaceChildren()
    updates.onmessage = null
    forget()
  }
  const frame:Frame = {
    identity,page,binding,documentBinding:binding,kind:'pdf',url:location.href,
    check:async () => {
      signal.throwIfAborted()
      if (busy && !enabled()) throw Error()
    },
    async ask(task) {
      signal.throwIfAborted()
      switch (task.op) {
        case 'selection': {
          if (!enabled() || document.hidden) return null
          const selected = layer.select()
          if (captureSignature !== undefined && captureSignature !== JSON.stringify(selected)) return null
          return pinSelection(blocks,selected)
        }
        case 'locate': {
          if (units*task.probes.length > 8_000_000) return task.probes.map(() => null)
          return Promise.all(task.probes.map(async probe => {
            const current = await candidates(blocks,task.nonce,probe)
            if (current === null) return null
            const legacy = legacyBlocks ? await candidates(legacyBlocks,task.nonce,probe) : []
            if (legacy === null) return null
            const hits = new Map([...current,...legacy].map(hit => [hit.start+':'+hit.hash,hit]))
            return [...hits.values()].map(hit => ({...hit,unavailable:!layer.range(hit.start,hit.start+probe.length)}))
          }))
        }
        case 'jump': return enabled() && layer.jump(task.start,task.end)
        case 'render': {
          layer.render(task.marks)
          bar.set(task.palette,task.singleKey)
          return true
        }
        default: return false
      }
    },
  }
  signal.throwIfAborted()
  let generation = 0
  const state = cardState()
  async function save(action:Action, inline = false, bare = false) {
    if (busy || signal.aborted || !enabled() || !current) return false
    const saving = current
    const signature = action.op === 'capture' ? JSON.stringify(layer.select()) : undefined
    captureSignature = signature
    busy = true
    try {
      if (bare && !await singleKey()) return false
      if (signature !== undefined && signature !== JSON.stringify(layer.select())) return false
      const result = await saving.run(action)
      if (action.op === 'capture' && typeof result === 'object' && result && 'confirmation' in result &&
          typeof result.confirmation === 'string') {
        if (!confirm(t('replacePassagesAndMoveTheir')) || signature !== JSON.stringify(layer.select())) return false
        if (await saving.run({...action,confirmation:result.confirmation}) !== true) return false
      } else if (result !== true) throw Error()
      await position(identity,page)
      let target:string | undefined
      if (action.op === 'note' || (action.op === 'delete' && state.note?.key === action.id)) {
        target = 'note-' + state.note?.key
        state.note = undefined
      }
      await draw()
      if (target) document.getElementById(target)?.focus()
      if (!inline) report(t('updatedLocally'))
      return true
    } catch {
      if (!signal.aborted && !inline) report(t('couldntSaveYourChangesWerent'))
      return false
    } finally {
      captureSignature = undefined
      busy = false
    }
  }
  async function draw() {
    const version = ++generation
    const keys = await singleKey()
    const next = await session(frame,keys)
    if (generation !== version) return
    const view = await next.render()
    signal.throwIfAborted()
    if (generation !== version) return
    current = next
    shortcuts = keys
    capture.replaceChildren()
    if (view.undo) {
      const undo = button(t('undo'),() => void save({op:'undo'}))
      undo.type = 'button'
      capture.append(undo)
    }
    const actions = studyActions(view,report)
    study.hidden = !actions.childElementCount
    study.replaceChildren(actions)
    passages.replaceChildren(cards(view,async action => { await save(action) },report,state))
  }
  updates.onmessage = () => {
    document.querySelector('dialog')?.close()
    bar.clear()
    forget()
    void draw().catch(() => {
      if (!signal.aborted) report(t('couldntSaveYourChangesWerent'))
    })
  }
  notice.addEventListener('message',() => {
    void singleKey().then(keys => {
      if (!signal.aborted && keys !== shortcuts) return draw()
    }).catch(() => {
      if (!signal.aborted) report(t('couldntSaveYourChangesWerent'))
    })
  },{signal})
  await draw()
  return {clear:() => { bar.dismiss(); getSelection()?.removeAllRanges() }}
}
