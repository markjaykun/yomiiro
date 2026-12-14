import { t, uiLocale } from '../copy'
import { button, dialog, dropdown, el, input, label, line, modal } from './ui'
import type { Catalog } from './catalog'
import type { Commit } from './manage'
import { organize } from './organize'

const builtins = [
  [t('personalTutor'), t('groupTheHighlightsByTopic')],
  [t('technicalDeepDive'), t('explainAssumptionsMechanismsAndTrade')],
  [t('researchAssistant'), t('separateSourceClaimsFromInference')],
  [t('examPreparation'), t('quizMeOnOneConcept')],
  [t('implementationPlanning'), t('turnTheIdeasIntoSmall')],
  [t('socraticLearning'), t('askOneGuidingQuestionAt')],
] as const
export function templates(c:Catalog) {
  return [...builtins.map(([name,instruction],i) => ({ id:String(i),name,instruction })),
    ...c.of('prompt')]
}
export function settings(c:Catalog,commit:Commit) {
  const {body:content,open} = modal(t('studySettings'))
  const old = c.of('preferences')[0]
  const language = input('text',old?.responseLanguage || navigator.language)
  const guidance = el('textarea')
  guidance.value = old?.guidance ?? ''
  content.append(label(t('aiResponseLanguage'),language),label(t('globalGuidance'),guidance),
    button(t('saveSettings'),() => commit(rows => organize(rows,{
      op:'settings',language:old?.language ?? uiLocale(),
      responseLanguage:language.value,guidance:guidance.value,
    }))),el('h3',t('customTemplates')))
  const list = c.of('prompt')
  const pick = dropdown(content,t('template'),[['',t('createNew')],...list.map(p => [p.id,p.name])])
  const name = input('text')
  const body = el('textarea')
  body.rows = 4
  const remove = button(t('deleteTemplate'),() => {
    if (pick.value && confirm(t('deleteThisTemplate')))
      return commit(rows => organize(rows,{op:'remove',id:pick.value}))
  })
  remove.disabled = true
  pick.onchange = () => {
    const selected = list.find(p => p.id === pick.value)
    name.value = selected?.name ?? ''
    body.value = selected?.instruction ?? ''
    remove.disabled = !selected
  }
  content.append(label(t('name'),name),label(t('instructions'),body),
    line(button(t('saveTemplate'),() => commit(rows => organize(rows,{
      op:'prompt',id:pick.value || undefined,name:name.value,instruction:body.value,
    }))),remove))
  open(line(button(t('close'),() => dialog.close())),language)
}
