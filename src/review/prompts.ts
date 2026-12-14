import { t, button, dialog, dropdown, el, input, label, line, modal } from './ui'
import type { Catalog } from './catalog'
import type { Commit } from './manage'
import { organize } from './organize'

const builtins = [
  [t('Personal tutor','個人指導'), t(
    'Group the highlights by topic across sources. Start with a short menu and ask which topic to explore. Prioritize my questions. Apply tag guidance as we reach each passage. Check understanding before moving on.',
    '複数の出典のハイライトを話題ごとにまとめてください。最初に短い選択肢を示し、どの話題を掘り下げたいか尋ねてください。私の質問を優先してください。各箇所を扱うときにタグの指示を適用し、次に進む前に理解を確認してください。')],
  [t('Technical deep dive','技術解説'), t(
    'Explain assumptions, mechanisms and trade-offs with a worked example and a counterexample.',
    '前提、仕組み、トレードオフを、解き方を示した具体例と反例を使って説明してください。')],
  [t('Research assistant','研究支援'), t(
    'Separate source claims from inference. Identify gaps, conflicting evidence and follow-up questions.',
    '出典が述べている主張と推論を分けてください。不足している点、矛盾する証拠、追加で調べるべき質問を挙げてください。')],
  [t('Exam preparation','試験対策'), t(
    'Quiz me on one concept at a time. Wait for my answer, then explain mistakes and suggest a review exercise.',
    '一度に一つの概念について問題を出してください。私の回答を待ち、間違いを説明してから復習問題を提案してください。')],
  [t('Implementation planning','実装計画'), t(
    'Turn the ideas into small implementation steps with prerequisites, risks and tests.',
    'アイデアを小さな実装手順に分け、前提条件、リスク、テストを示してください。')],
  [t('Socratic learning','対話学習'), t(
    'Ask one guiding question at a time. Let me reason before giving hints or conclusions.',
    '考えを深める質問を一度に一つずつしてください。ヒントや結論を示す前に、私が考える時間を取ってください。')],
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
