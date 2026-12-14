import { t } from '../copy'
import type { Snapshot } from '../library/database'
import { eligible,outcome,reviewItem,startReview } from './daily'
import type { Catalog } from './catalog'
import { byId,button,el,line,title } from './ui'

const daily = byId('daily')
const entry = byId('review-start')
const reviewToday = t('reviewToday')
const retryLabel = t('retry')
const unavailable = t('thisHighlightIsNoLonger')
type Local = { snapshot:Snapshot, missing:Set<string> }

export function dailyReview(fresh:() => Promise<Local>,write:(revision:string,rows:Snapshot['rows']) => Promise<unknown>,
  back:() => void, detached:() => void) {
  function start(c:Catalog) {
    const session = startReview(c.entries)
    if (!session.ids.length || !daily.hidden) return
    const headline = el('h1',reviewToday)
    const feedback = el('p')
    feedback.setAttribute('role','status')
    const step = el('div')
    daily.replaceChildren(headline,feedback,step)
    daily.hidden = false
    document.body.classList.add('in-review')
    let shown:string|undefined
    let busy = false
    let actions:HTMLElement|undefined
    const interactive = (caption:string,call:() => unknown) => button(caption,() => {
      if (!busy) return call()
    })
    function setBusy(value:boolean) {
      busy = value
      if (value) step.setAttribute('aria-busy','true')
      else step.removeAttribute('aria-busy')
      for (const control of actions?.querySelectorAll('button') ?? []) {
        if (value) control.setAttribute('aria-disabled','true')
        else control.removeAttribute('aria-disabled')
      }
    }
    function end() {
      document.body.classList.remove('in-review')
      daily.hidden = true
      daily.replaceChildren()
      back()
    }
    const endButton = () => interactive(t('endReview'),end)
    function focusHeading(text:string) {
      const heading = el('h2',text)
      heading.tabIndex = -1
      step.replaceChildren(heading)
      heading.focus()
      return heading
    }
    function fail() {
      feedback.textContent = t('couldntUpdateTheHighlightRetry')
      const retry = interactive(retryLabel,load)
      retry.className = 'primary'
      actions?.replaceChildren(retry,interactive(t('skip'),() => decide('skip')),endButton())
      retry.focus()
    }
    function advance(skipped:boolean) {
      if (skipped) session.skipped++
      else session.reviewed++
      session.index++
    }
    function render(item:NonNullable<ReturnType<typeof reviewItem>>) {
      const current = session.index+1
      const total = session.ids.length
      const heading = focusHeading(t('reviewProgress',{current,total}))
      const progress = el('progress')
      progress.max = total
      progress.value = current
      progress.setAttribute('aria-hidden','true')
      const card = el('article')
      card.className = 'mark highlight-card'
      card.style.setProperty('--color',item.tag.color)
      card.append(el('small',`${item.tag.name} · ${title(item.source)}`),
        el('blockquote',item.segments.map(s => s.quote).join('\n')))
      if (item.annotations.length) {
        const notes = el('details')
        notes.append(el('summary',t('noteCount',{count:item.annotations.length})))
        for (const note of item.annotations) {
          const text = el('p',note.text)
          text.className = 'note'
          notes.append(text)
        }
        card.append(notes)
      }
      const understood = interactive(t('markUnderstood'),() => decide('understood'))
      understood.className = 'primary'
      actions = line(understood,interactive(t('keepReviewing'),() => decide('reviewing')),
        interactive(t('skip'),() => decide('skip')),endButton())
      actions.classList.add('review-outcomes')
      heading.after(progress,card,actions)
    }
    async function load() {
      const id = session.ids[session.index]
      if (!id) {
        focusHeading(t('reviewComplete'))
        const reviewed = session.reviewed
        const skipped = session.skipped
        const done = button(t('backToReviewQueue'),end)
        done.className = 'primary'
        step.append(el('p',t('reviewedCount',{count:reviewed})),
          el('p',t('skippedCount',{count:skipped})),done)
        return
      }
      setBusy(true)
      try {
        const {snapshot,missing} = await fresh()
        const item = reviewItem(snapshot.rows,id,missing)
        if (!item) {
          feedback.textContent = unavailable
          advance(true)
        } else {
          shown = snapshot.revision
          render(item)
          return
        }
      } catch {
        fail()
        return
      } finally { setBusy(false) }
      await load()
    }
    async function decide(decision:'understood'|'reviewing'|'skip') {
      setBusy(true)
      feedback.textContent = ''
      try {
        const latest = await fresh().catch(error => {
          if (decision !== 'skip') throw error
        })
        const item = latest && reviewItem(latest.snapshot.rows,session.ids[session.index]!,latest.missing)
        if (latest && !item) feedback.textContent = unavailable
        if (decision !== 'skip' && latest && item) {
          const rows = outcome(latest.snapshot,shown!,item.mark,decision)
          if (rows) await write(latest.snapshot.revision,rows)
          advance(false)
        } else advance(true)
      } catch {
        fail()
        return
      } finally { setBusy(false) }
      await load()
    }
    focusHeading(t('loadingReview'))
    actions = line(endButton())
    step.append(actions)
    void load()
  }
  return {
    show(c?:Catalog) {
      entry.replaceChildren()
      if (!c) return
      const count = eligible(c.entries).length
      const group = el('section')
      const label = el('h2',reviewToday)
      label.id = 'review-today'
      group.setAttribute('aria-labelledby',label.id)
      const begin = button(t('startReview'),() => start(c))
      begin.className = 'primary'
      group.append(label,el('p',t('takeAMomentToRevisit')))
      if (count) group.append(line(begin,el('small',t('eligibleReviewCount',{count}))))
      else {
        group.append(el('p',t('noHighlightsAreReadyTo')))
        if (c.entries.some(e => e.missing))
          group.append(line(button(t('seeDetachedHighlights'),detached)))
      }
      entry.append(group)
    },
  }
}
