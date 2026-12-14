import { t } from '../copy'
import { plan, type Options } from './export'
import { templates } from './prompts'
import { button,dialog,dropdown,el,input,label,line,modal } from './ui'
import type { Catalog } from './catalog'

type Selection = {
  selected:Set<string>, docs:Set<string>, notes:Set<string>, results:string[], current?:string
}

export function disclose(c:Catalog,s:Selection) {
  const {body,open} = modal(t('exportHighlights'))
  const fields = el('div')
  fields.id = 'export-options'
  fields.className = 'export-groups'
  const previewPane = el('div')
  previewPane.id = 'export-preview'
  previewPane.className = 'export-groups'
  previewPane.hidden = true

  const includeGroup = el('section')
  includeGroup.className = 'export-group'
  includeGroup.append(el('h3',t('whatToInclude')))
  const target = dropdown(includeGroup,t('include'),[
    ['selected',t('checkedPassagesOrDocuments')],
    ['filtered',t('allMatchingHighlights')],
    ['current',t('allFromCurrentDocument')],
    ['library',t('entireLibraryOfHighlights')],
  ],s.selected.size || s.docs.size || s.notes.size ? 'selected':'filtered')
  const format = dropdown(includeGroup,t('format'),[
    ['markdown','Markdown'],['json','JSON · v1'],['ai',t('copyForAi')],
  ])
  const scope = dropdown(includeGroup,t('sourceContext'),[
    ['quote',t('quoteOnly')],['paragraph',t('paragraph')],
    ['section',t('sectionFromSnapshot')],['custom',t('customSurroundings')],
    ['full',t('fullSavedDocument')],
  ],'paragraph')
  const radius = input('number','32')
  radius.min = '0'
  radius.max = '2048'
  const context = label(t('charactersPerSide'),radius)
  includeGroup.append(context,el('small',t('includedDocumentNotes',{count:s.notes.size})))

  const more = el('details')
  more.id = 'more-export-options'
  more.append(el('summary',t('moreExportOptions')))
  const checks = el('div')
  checks.className = 'export-checks'
  function toggle(key:string,text:string) {
    const box = input('checkbox')
    box.id = 'include-'+key
    checks.append(label(text,box))
    return box
  }
  const title = toggle('title',t('title'))
  const url = toggle('url',t('urlWithoutQueryOrFragment'))
  const location = toggle('location',t('pageIfSaved'))
  const annotations = toggle('annotations',t('passageNotes'))
  const date = toggle('date',t('date'))
  const status = toggle('status',t('reviewStatus'))
  const tags = toggle('tags',t('tagDefinitions'))
  const instructions = toggle('instructions',t('studyInstructions'))
  more.append(checks)

  const ai = el('section')
  ai.id = 'ai-options'
  ai.className = 'export-group'
  ai.append(el('p',t('yomiiroDoesntSendThisTo')))
  const prompts = templates(c)
  const template = dropdown(ai,t('studyTask'),prompts.map(p => [p.id,p.name]))
  const task = el('textarea')
  task.rows = 4
  task.value = prompts[0]!.instruction
  template.onchange = () => { task.value = prompts.find(p => p.id === template.value)!.instruction }
  const prefs = c.of('preferences')[0]
  const language = input('text',prefs?.responseLanguage || navigator.language)
  ai.append(label(t('taskSentOnlyIfYou'),task),
    label(t('responseLanguage'),language))

  const error = el('p')
  error.id = 'export-error'
  error.setAttribute('role','status')
  fields.append(includeGroup,more,ai,error)

  const footer = line()
  footer.id = 'export-footer'
  const show = button(t('previewExactText'),preview)
  show.id = 'preview'
  show.className = 'primary'
  const cancelOptions = button(t('cancel'),() => dialog.close())

  function showOptions(focusTarget:HTMLElement = show) {
    previewPane.replaceChildren()
    previewPane.hidden = true
    fields.hidden = false
    footer.replaceChildren(show,cancelOptions)
    ai.hidden = format.value !== 'ai'
    context.hidden = scope.value !== 'custom'
    focusTarget.focus()
  }

  function invalidate() {
    previewPane.replaceChildren()
    previewPane.hidden = true
    fields.hidden = false
    error.textContent = ''
    footer.replaceChildren(show,cancelOptions)
    ai.hidden = format.value !== 'ai'
    context.hidden = scope.value !== 'custom'
  }
  fields.oninput = fields.onchange = invalidate
  invalidate()

  function preview() {
    invalidate()
    const full = scope.value === 'full'
    if (full && !confirm(t('includeAllSavedTextFrom'))) return
    const ids = target.value === 'filtered' ? s.results : c.entries.filter(({mark}) =>
      target.value === 'library' || (target.value === 'current' ? mark.document === s.current :
        s.selected.has(mark.id) || s.docs.has(mark.document))).map(e => e.mark.id)
    if (!ids.length && !s.notes.size) {
      error.textContent = t('noMatchingHighlightsChangeThe')
      return
    }
    const config:Options = { format:format.value as Options['format'],scope:scope.value as Options['scope'],
      radius:scope.value === 'custom' ? radius.valueAsNumber : 0,title:title.checked,url:url.checked,
      location:location.checked,annotations:annotations.checked,date:date.checked,status:status.checked,
      tags:tags.checked,instructions:instructions.checked,prompt:task.value,language:language.value,guidance:prefs?.guidance }
    let result
    try { result = plan(c,ids,s.notes,config) }
    catch {
      error.textContent = t('checkLengthOrNarrowThe')
      return
    }
    if (result.gaps) {
      error.textContent = t('savedContextIsUnavailableTry')
      return
    }
    const { text,tokens,count } = result
    const summaryGroup = el('section')
    summaryGroup.className = 'export-group'
    const heading = el('h3',t('exportSummary',{count,tokens}))
    heading.id = 'preview-heading'
    heading.tabIndex = -1
    summaryGroup.append(heading)
    summaryGroup.append(el('p',t('readableOutputIsNotEncrypted')))
    if (config.format === 'ai')
      summaryGroup.append(el('p',t('yomiiroDoesntSendThisTo')))
    if (tokens > 8000) summaryGroup.append(el('strong',t('largeOutputCheckTheDestination')))
    if (result.partial) summaryGroup.append(el('p',t('partialSnapshotSomeContentMay')))
    if (url.checked || /https?:\/\//i.test(text)) summaryGroup.append(el('p',t('checkLinksAndPathsFor')))

    const display = el('pre',text)
    display.tabIndex = 0
    const change = button(t('changeOptions'),() => showOptions(show))
    change.id = 'change-options'
    const message = el('p')
    message.id = 'copy-status'
    message.setAttribute('role','status')

    const copy = button(t('copyText'),async () => {
      try {
        await navigator.clipboard.writeText(text)
        message.textContent = t('copiedReview')
      } catch {
        message.textContent = t('couldntCopySelectAndCopy')
      }
    })
    copy.id = 'copy'
    copy.className = 'primary'
    const download = button(t('saveReadableFile'),() => {
      const a = el('a')
      const json = config.format === 'json'
      a.download = 'yomiiro-study.'+(json ? 'json':'md')
      const href = URL.createObjectURL(new Blob([text],{type:json ? 'application/json':'text/markdown'}))
      a.href = href
      a.click()
      setTimeout(() => URL.revokeObjectURL(href),30000)
    })
    download.id = 'download'
    const cancelPreview = button(t('cancel'),() => dialog.close())

    previewPane.replaceChildren(summaryGroup,display,line(change),message)
    fields.hidden = true
    previewPane.hidden = false
    footer.replaceChildren(copy,download,cancelPreview)
    heading.focus()
  }

  body.append(fields,previewPane)
  open(footer,target,true)
}
