import type { Of } from '../reading/edit'
import { t } from '../copy'
import { assistants, fresh, homepage, preferredAssistant, rememberAssistant, studyPrompt } from './assistant'
import type { Catalog } from './catalog'
import { templates } from './prompts'
import { button, dialog, dropdown, el, input, label, line, modal } from './ui'

export function ask(c:Catalog, revision:string, selection:Iterable<string>,previous?:Of<'learning'>) {
  const ids = new Set(selection)
  const entries = c.entries.filter(e => ids.has(e.mark.id))
  if (!ids.size || entries.length !== ids.size || dialog.open) return
  const {body,open} = modal(t('askAi'))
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
  template.onchange = () => {
    task.value = drafts.get(template.value) ?? choices[template.selectedIndex]!.instruction
  }
  const own = button(t('ownQuestion'),() => {
    template.value = 'custom'
    task.value = drafts.get('custom') ?? ''
    error.textContent = ''
    task.focus()
  })
  own.className = 'ask-custom'
  const question = label(t('yourQuestion'),task)
  const taskGroup = el('div')
  taskGroup.append(question,own)
  const language = input('text',c.of('preferences')[0]?.responseLanguage || navigator.language)
  language.maxLength = 128
  fields.append(taskGroup,label(t('responseLanguage'),language))

  const include = input('checkbox')
  if (previous) {
    if (entries.length !== 1 || !entries[0]!.learning.includes(previous)) return
    template.value = 'custom'
    task.value = previous.question
    drafts.set('custom',previous.question)
    const detail = el('details')
    detail.append(el('summary',t('explanation')),el('p',previous.explanation))
    fields.append(label(t('includeExplanation'),include),detail)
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
  const destination = dropdown(fields,t('assistant'),[
    ['',t('copyOnly')],...assistants.map(([name,url]) => [url,name]),['custom',t('customSite')],
  ])
  destination.id = 'assistant'
  const custom = input('url')
  custom.maxLength = 512
  custom.autocomplete = 'off'
  custom.placeholder = 'https://example.org'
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
  const onMac = navigator.platform.startsWith('Mac')
  const modifier = onMac ? 'Meta' : 'Control'
  function shortcut(action:HTMLButtonElement,shift:boolean) {
    const keys = (onMac ? '⌘' : 'Ctrl+') + (shift ? (onMac ? '⇧' : 'Shift+') : '') + 'Enter'
    const hint = el('kbd',keys)
    hint.setAttribute('aria-hidden','true')
    action.append(hint)
    action.setAttribute('aria-keyshortcuts',modifier+(shift ? '+Shift' : '')+'+Enter')
  }
  shortcut(show,false)
  // Confine shortcuts to this dialog. Never open a site from a shortcut.
  function keys(event:KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.altKey ||
        event.key !== 'Enter' || !(onMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey)) return
    event.preventDefault()
    if (event.repeat) return
    if (!fields.hidden && !event.shiftKey) show.click()
    else if (!preview.hidden && event.shiftKey) footer.querySelector<HTMLButtonElement>('.ask-copy')?.click()
  }
  body.onkeydown = footer.onkeydown = keys
  function reset() {
    error.textContent = ''
    summary.hidden = false
    fields.hidden = false
    preview.hidden = true
    preview.replaceChildren()
    footer.replaceChildren(show,cancel)
  }
  // A delayed change event can fire on blur when keyboard preview moves focus.
  fields.oninput = () => {
    if (fields.hidden) reset()
    else error.textContent = ''
  }
  function review() {
    touched = true
    const url = origin()
    if (url === undefined) return invalidSite()
    if (!task.value.trim()) {
      error.textContent = t('enterQuestion')
      task.focus()
      return
    }
    let result
    try {
      result = studyPrompt(c,ids,{prompt:task.value,language:language.value,paragraph:context.checked,
        instructions:instructions.checked,notes,explanationId:include.checked ? previous?.id : undefined})
    } catch {
      error.textContent = t('checkLengthOrNarrowThe')
      return
    }
    if (result.gaps) {
      error.textContent = t('savedContextIsUnavailableTry')
      return
    }
    const {text,count,tokens} = result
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
        if (!current()) return
        message.textContent = t('copiedReview')
        if (launch && url) {
          try { await chrome.tabs.create({url}) }
          catch { message.textContent = t('openFailed') }
        }
      } catch { message.textContent = t('couldntCopySelectAndCopy') }
      finally { busy = false }
    }
    const copyOnly = button(t('copyPrompt'),() => copy(false))
    copyOnly.classList.add('ask-copy')
    shortcut(copyOnly,true)
    const launch = button(t('copyAndOpen'),() => copy(true))
    const primary = url ? launch : copyOnly
    primary.classList.add('primary')
    footer.replaceChildren(copyOnly,...(url ? [launch] : []),
      button(t('changeOptions'),() => { reset(); show.focus() }),cancel)
    summary.hidden = true
    fields.hidden = true
    preview.hidden = false
    heading.focus()
  }
  open(footer,task,true)
}
