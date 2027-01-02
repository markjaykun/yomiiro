import { onEnter, shortcut } from './shortcuts'
import type { Of } from '../reading/edit'
import { t } from '../copy'
import { assistants, fresh, homepage, preferredAssistant, rememberAssistant, studyPrompt } from './assistant'
import type { Catalog } from './catalog'
import { rememberBatch } from './batch-store'
import { batchLimit, prepareBatch, type Batch } from './batch'
import { quickTasks } from './quick-tasks'
import { templates } from './prompts'
import { button, dialog, dropdown, el, input, label, line, modal } from './ui'

export function ask(c:Catalog, revision:string, selection:Iterable<string>,previous?:Of<'learning'>,
  startImport?:() => void) {
  const ids = new Set(selection)
  const entries = c.entries.filter(e => ids.has(e.mark.id))
  if (!ids.size || entries.length !== ids.size || dialog.open) return
  const {body,open} = modal(t(previous ? 'followUp' : 'askAi'))
  body.classList.add('ask')
  const fields = el('div')
  const summary = el('small',t('selectedCount',{count:ids.size})+' '+t('quoteDefault'))
  const choices = [{id:'explain',name:t('explainSimply'),instruction:t('simpleExample')},...templates(c),
    {id:'custom',name:t('ownQuestion'),instruction:''}]
  const template = dropdown(fields,t('studyTask'),choices.map(p => [p.id,p.name]))
  const task = el('textarea')
  task.rows = 3
  task.maxLength = 8192
  task.spellcheck = false
  task.value = choices[0]!.instruction
  const drafts = new Map<string,string>()
  task.placeholder = t('questionExample')
  task.oninput = () => drafts.set(template.value,task.value)
  function choose(id:string,focus = true) {
    generation++
    template.value = id
    own.hidden = id === 'custom'
    task.value = drafts.get(id) ?? choices[template.selectedIndex]!.instruction
    error.textContent = ''
    quick.refresh()
    if (focus) task.focus()
  }
  template.onchange = () => choose(template.value,false)
  const own = button(t('ownQuestion'),() => choose('custom'))
  const quick = quickTasks(template,choose)
  fields.prepend(quick.shortcuts)
  own.className = 'ask-custom'
  const question = label(t('yourQuestion'),task)
  const taskGroup = el('div')
  taskGroup.append(question,line(own,quick.toggle),quick.settings)
  const language = input('text',c.of('preferences')[0]?.responseLanguage || navigator.language)
  language.maxLength = 128
  fields.append(taskGroup,label(t('responseLanguage'),language))

  const include = input('checkbox')
  if (entries.length === 1) {
    const quote = el('blockquote',entries[0]!.segments.map(s => s.quote).join(' … '))
    quote.className = 'follow-source'
    quote.tabIndex = 0
    fields.prepend(quote)
  }
  if (previous) {
    if (entries.length !== 1 || !entries[0]!.learning.includes(previous)) return
    own.hidden = true
    template.value = 'custom'
    task.value = previous.question
    drafts.set('custom',previous.question)
    const prior = el('section')
    prior.className = 'prior-answer'
    const detail = el('details')
    detail.append(el('summary',t('reviewExplanation')),el('p',previous.explanation))
    prior.append(label(t('includeExplanation'),include),detail)
    fields.append(prior)
  }

  const options = el('details')
  const context = input('checkbox')
  const instructions = input('checkbox')
  options.append(el('summary',t('optionalContext')),label(t('paragraph'),context),
    label(t('studyInstructions'),instructions))
  const notes = new Set<string>()
  for (const entry of entries) for (const note of entry.annotations) {
    const check = input('checkbox')
    check.onchange = () => { if (check.checked) notes.add(note.id); else notes.delete(note.id) }
    options.append(label(note.text,check))
  }
  fields.append(options)
  const structured = input('checkbox')
  if (!previous && ids.size <= batchLimit) fields.append(label(t('structuredResponse'),structured),
    el('small',t('structuredHint')))
  else if (!previous) fields.append(el('small',t('structuredLimit')))
  const destination = dropdown(fields,t('assistant'),[
    ['',t('copyOnly')],...assistants.map(([name,url]) => [url,name]),['custom',t('customSite')],
  ])
  destination.id = 'assistant'
  const custom = input('url')
  custom.maxLength = 512
  custom.autocomplete = 'off'
  custom.placeholder = 'https://example.org'
  custom.oninput = () => { status.textContent = '' }
  const site = label(t('assistantHomepage'),custom)
  site.hidden = true
  const status = el('small')
  status.setAttribute('role','status')
  const origin = () => destination.value === '' ? '' :
    homepage(destination.value === 'custom' ? custom.value.trim() : destination.value)
  let touched = false
  const remember = button(t('makeDefault'),async () => {
    touched = true
    const url = origin()
    if (url === undefined) return invalidSite()
    try {
      await rememberAssistant(url)
      status.textContent = t('defaultSaved')
    } catch { status.textContent = t('defaultFailed') }
  })
  destination.onchange = () => {
    touched = true
    site.hidden = destination.value !== 'custom'
    status.textContent = ''
  }
  void preferredAssistant().then(saved => {
    if (!saved || touched || fields.hidden || !fields.isConnected) return
    status.textContent = t('deviceDefault')
    destination.value = assistants.some(([,url]) => url === saved) ? saved : 'custom'
    if (destination.value === 'custom') {
      site.hidden = false
      custom.value = saved
    }
  }).catch(() => {})
  fields.append(site,line(remember,status))
  const error = el('p')
  error.setAttribute('role','alert')
  function invalidSite() {
    error.textContent = t('invalidAssistant')
    custom.focus()
  }
  const preview = el('section')
  preview.hidden = true
  body.append(summary,fields,error,preview)
  const cancel = button(t('cancel'),() => dialog.close())
  const show = button(t('previewExactText'),review)
  show.className = 'primary'
  const footer = line(show,cancel)
  shortcut(show)
  for (const scope of [body,footer]) {
    scope.addEventListener('keydown',event => { if (!fields.hidden) quick.keydown(event) })
    onEnter(scope,() => { if (!fields.hidden) show.click() })
    onEnter(scope,() => {
      if (!preview.hidden) footer.querySelector<HTMLButtonElement>('.ask-copy')?.click()
    },true)
  }
  function reset() {
    generation++
    error.textContent = ''
    summary.hidden = false
    fields.hidden = false
    preview.hidden = true
    preview.replaceChildren()
    footer.replaceChildren(show,cancel)
  }
  // A delayed change event can fire on blur when keyboard preview moves focus.
  fields.oninput = () => {
    generation++
    if (fields.hidden) reset()
    else error.textContent = ''
  }
  let generation = 0
  async function review() {
    const run = ++generation
    touched = true
    const url = origin()
    if (url === undefined) return invalidSite()
    if (!task.value.trim()) {
      error.textContent = t('enterQuestion')
      task.focus()
      return
    }
    let result
    let batch:Batch|undefined
    try {
      if (structured.checked) batch = await prepareBatch(c,ids)
      if (run !== generation || !dialog.open || !fields.isConnected || fields.hidden) return
      result = studyPrompt(c,ids,{prompt:task.value,language:language.value,paragraph:context.checked,
        instructions:instructions.checked,notes,explanationId:include.checked ? previous?.id : undefined,batch})
    } catch {
      if (run !== generation || !fields.isConnected) return
      error.textContent = t('checkLengthOrNarrowThe')
      return
    }
    if (result.gaps) {
      error.textContent = t('savedContextIsUnavailableTry')
      return
    }
    const {text,count,tokens} = result
    const taskId = template.value
    const display = el('pre',text)
    display.tabIndex = 0
    const heading = el('h3',url ? t('opensSite',{site:url}) : t('copyOnly'))
    heading.tabIndex = -1
    const message = el('p')
    message.setAttribute('role','status')
    preview.replaceChildren(heading,el('small',t('exportSummary',{count,tokens})),
      el('p',t('manualPaste')),display)
    if (result.partial) preview.append(el('small',t('partialSnapshotSomeContentMay')))
    if (tokens > 8000) preview.append(el('strong',t('largeOutputCheckTheDestination')))
    preview.insertBefore(message,display)
    const current = () => dialog.open && display.isConnected && display.textContent === text
    const bringBack = button(t('importAiResponse'),async () => {
      if (!current() || busy) return
      if (startImport) return startImport()
      try { await chrome.tabs.create({url:'library.html#import'}) }
      catch { message.textContent = t('importFromLibrary') }
    })
    let busy = false
    async function copy(launch:boolean) {
      if (busy || !current()) return
      busy = true
      try {
        if (!await fresh(revision).catch(() => false)) {
          reset()
          error.textContent = t('staleQuestion')
          cancel.focus()
          return
        }
        if (!current()) return
        await navigator.clipboard.writeText(text)
        quick.copied(taskId)
        if (batch) {
          try { await rememberBatch(batch,revision) }
          catch { message.textContent = t('copiedWithoutMapping'); return }
          if (current() && !bringBack.isConnected) preview.insertBefore(bringBack,display)
        }
        if (!current()) return
        message.textContent = t('copiedReview')
        if (launch && url) {
          try { await chrome.tabs.create({url}) }
          catch { message.textContent = t('openFailed') }
        }
      } catch { message.textContent = t(batch ? 'retryStructuredCopy' : 'couldntCopySelectAndCopy') }
      finally { busy = false }
    }
    const copyOnly = button(t('copyPrompt'),() => copy(false))
    copyOnly.classList.add('ask-copy')
    shortcut(copyOnly,true)
    const launch = button(t('copyAndOpen'),() => copy(true))
    const primary = url ? launch : copyOnly
    primary.classList.add('primary')
    footer.replaceChildren(copyOnly,...(url ? [launch] : []),
      button(t('changeOptions'),() => { reset(); task.focus() }),cancel)
    summary.hidden = true
    fields.hidden = true
    preview.hidden = false
    heading.focus()
  }
  open(footer,task,true)
}
