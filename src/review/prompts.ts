import { t, button, dialog, dropdown, el, input, label, line, modal } from './ui'
import type { Catalog } from './catalog'
import type { Commit } from './manage'
import { organize } from './organize'

const builtins = [
  [t('Personal tutor','個人指導'), 'Group the highlights by topic across sources. Start with a short menu and ask which topic to explore. Prioritize my questions. Apply tag guidance as we reach each passage. Check understanding before moving on.'],
  [t('Technical deep dive','技術解説'), 'Explain assumptions, mechanisms and trade-offs with a worked example and a counterexample.'],
  [t('Research assistant','研究支援'), 'Separate source claims from inference. Identify gaps, conflicting evidence and follow-up questions.'],
  [t('Exam preparation','試験対策'), 'Quiz me on one concept at a time. Wait for my answer, then explain mistakes and suggest a review exercise.'],
  [t('Implementation planning','実装計画'), 'Turn the ideas into small implementation steps with prerequisites, risks and tests.'],
  [t('Socratic learning','対話学習'), 'Ask one guiding question at a time. Let me reason before giving hints or conclusions.'],
] as const
export function templates(c:Catalog) {
  return [...builtins.map(([name,instruction],i) => ({ id:String(i),name,instruction })),
    ...c.of('prompt')]
}
export function settings(c:Catalog,commit:Commit) {
  const {body:content,open} = modal(t('Study settings','学習設定'))
  const old = c.of('preferences')[0]
  const language = input('text',old?.responseLanguage || navigator.language)
  const guidance = el('textarea')
  guidance.value = old?.guidance ?? ''
  content.append(label(t('AI response language','回答言語'),language),label(t('Global guidance','共通指示'),guidance),
    button(t('Save settings','設定を保存'),() => commit(rows => organize(rows,{
      op:'settings',language:old?.language ?? (navigator.language.startsWith('ja') ? 'ja':'en'),
      responseLanguage:language.value,guidance:guidance.value,
    }))),el('h3',t('Custom templates','カスタムテンプレート')))
  const list = c.of('prompt')
  const pick = dropdown(content,t('Template','テンプレート'),[['',t('Create new','新規作成')],...list.map(p => [p.id,p.name])])
  const name = input('text')
  const body = el('textarea')
  body.rows = 4
  const remove = button(t('Delete template','削除'),() => {
    if (pick.value && confirm(t('Delete this template?','削除しますか？')))
      return commit(rows => organize(rows,{op:'remove',id:pick.value}))
  })
  remove.disabled = true
  pick.onchange = () => {
    const selected = list.find(p => p.id === pick.value)
    name.value = selected?.name ?? ''
    body.value = selected?.instruction ?? ''
    remove.disabled = !selected
  }
  content.append(label(t('Name','名前'),name),label(t('Instructions','指示'),body),
    line(button(t('Save template','テンプレートを保存'),() => commit(rows => organize(rows,{
      op:'prompt',id:pick.value || undefined,name:name.value,instruction:body.value,
    }))),remove))
  open(line(button(t('Close','閉じる'),() => dialog.close())),language)
}
