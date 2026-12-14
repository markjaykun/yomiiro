import { plan, type Options } from './export'
import { templates } from './prompts'
import { button,dialog,dropdown,el,input,label,line,modal,t } from './ui'
import type { Catalog } from './catalog'

type Selection = {
  selected:Set<string>, docs:Set<string>, notes:Set<string>, results:string[], current?:string
}

export function disclose(c:Catalog,s:Selection) {
  const {body,open} = modal(t('Export highlights','ハイライトを書き出す'))
  const fields = el('div')
  fields.id = 'export-options'
  fields.className = 'export-groups'
  const previewPane = el('div')
  previewPane.id = 'export-preview'
  previewPane.className = 'export-groups'
  previewPane.hidden = true

  const includeGroup = el('section')
  includeGroup.className = 'export-group'
  includeGroup.append(el('h3',t('What to include','書き出す内容')))
  const target = dropdown(includeGroup,t('Include','対象'),[
    ['selected',t('Checked passages or documents','選択した項目または文書')],
    ['filtered',t('All matching highlights','絞り込んだハイライト')],
    ['current',t('All from current document','現在の文書のすべて')],
    ['library',t('Entire library of highlights','全ハイライト')],
  ],s.selected.size || s.docs.size || s.notes.size ? 'selected':'filtered')
  const format = dropdown(includeGroup,t('Format','形式'),[
    ['markdown','Markdown'],['json','JSON · v1'],['ai',t('Copy for AI','AI 用プロンプト')],
  ])
  const scope = dropdown(includeGroup,t('Source context','出典の範囲'),[
    ['quote',t('Quote only','引用のみ')],['paragraph',t('Paragraph','段落')],
    ['section',t('Section from snapshot','保存した節')],['custom',t('Custom surroundings','前後を指定')],
    ['full',t('Full saved document','保存した本文全体')],
  ],'paragraph')
  const radius = input('number','32')
  radius.min = '0'
  radius.max = '2048'
  const context = label(t('Characters per side · 0–2048','前後の文字数 · 0–2048'),radius)
  includeGroup.append(context,el('small',t('Explicitly checked document notes included in every scope · ',
    '全範囲に含む選択済み文書メモ · ')+s.notes.size))

  const more = el('details')
  more.id = 'more-export-options'
  more.append(el('summary',t('More export options','その他の書き出し設定')))
  const checks = el('div')
  checks.className = 'export-checks'
  function toggle(key:string,text:string) {
    const box = input('checkbox')
    box.id = 'include-'+key
    checks.append(label(text,box))
    return box
  }
  const title = toggle('title',t('Title','タイトル'))
  const url = toggle('url',t('URL without query or fragment','クエリとフラグメントを除く URL'))
  const location = toggle('location',t('Page if saved','保存済みのページ番号'))
  const annotations = toggle('annotations',t('Passage notes','ハイライトのメモ'))
  const date = toggle('date',t('Date','日付'))
  const status = toggle('status',t('Review status','学習状態'))
  const tags = toggle('tags',t('Tag definitions','タグ定義'))
  const instructions = toggle('instructions',t('Study instructions','学習指示'))
  more.append(checks)

  const ai = el('section')
  ai.id = 'ai-options'
  ai.className = 'export-group'
  ai.append(el('p',t('Yomiiro doesn’t send this to an AI service.','Yomiiro が AI サービスに内容を送信することはありません。')))
  const prompts = templates(c)
  const template = dropdown(ai,t('Study task','学習テンプレート'),prompts.map(p => [p.id,p.name]))
  const task = el('textarea')
  task.rows = 4
  task.value = prompts[0]!.instruction
  template.onchange = () => { task.value = prompts.find(p => p.id === template.value)!.instruction }
  const prefs = c.of('preferences')[0]
  const language = input('text',prefs?.responseLanguage || navigator.language)
  ai.append(label(t('Task sent only if you share it','自分で共有した場合のみ相手に伝わる指示'),task),
    label(t('Response language','回答言語'),language))

  const error = el('p')
  error.id = 'export-error'
  error.setAttribute('role','status')
  fields.append(includeGroup,more,ai,error)

  const footer = line()
  footer.id = 'export-footer'
  const show = button(t('Preview exact text','書き出す文章を確認'),preview)
  show.id = 'preview'
  show.className = 'primary'
  const cancelOptions = button(t('Cancel','キャンセル'),() => dialog.close())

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
    if (full && !confirm(t('Include all saved text from matching documents? This can expose unrelated passages.',
      '該当文書の保存済み本文をすべて含めますか？無関係な文章も含まれます。'))) return
    const ids = target.value === 'filtered' ? s.results : c.entries.filter(({mark}) =>
      target.value === 'library' || (target.value === 'current' ? mark.document === s.current :
        s.selected.has(mark.id) || s.docs.has(mark.document))).map(e => e.mark.id)
    if (!ids.length && !s.notes.size) {
      error.textContent = t('No matching highlights. Change the scope.','対象のハイライトがありません。範囲を変更してください。')
      return
    }
    const config:Options = { format:format.value as Options['format'],scope:scope.value as Options['scope'],
      radius:scope.value === 'custom' ? radius.valueAsNumber : 0,title:title.checked,url:url.checked,
      location:location.checked,annotations:annotations.checked,date:date.checked,status:status.checked,
      tags:tags.checked,instructions:instructions.checked,prompt:task.value,language:language.value,guidance:prefs?.guidance }
    let result
    try { result = plan(c,ids,s.notes,config) }
    catch {
      error.textContent = t('Check length or narrow the selection. No output generated.',
        '長さまたは範囲を確認してください。出力はありません。')
      return
    }
    if (result.gaps) {
      error.textContent = t('Saved context is unavailable. Try Quote only.',
        '保存済みの文脈を利用できません。「引用のみ」をお試しください。')
      return
    }
    const { text,tokens,count } = result
    const summaryGroup = el('section')
    summaryGroup.className = 'export-group'
    const heading = el('h3',count+t(' items · about ',' 件 · 約 ')+tokens+t(' tokens',' トークン'))
    heading.id = 'preview-heading'
    heading.tabIndex = -1
    summaryGroup.append(heading)
    summaryGroup.append(el('p',t('Readable output is not encrypted. Review it before sharing.',
      '書き出した内容は暗号化されません。共有前に内容を確認してください。')))
    if (config.format === 'ai')
      summaryGroup.append(el('p',t('Yomiiro doesn’t send this to an AI service.',
        'Yomiiro が AI サービスに内容を送信することはありません。')))
    if (tokens > 8000) summaryGroup.append(el('strong',t('Large output. Check the destination limit.','大きな出力です。上限を確認してください。')))
    if (result.partial) summaryGroup.append(el('p',t('Partial snapshot · Some content may be missing.','部分保存 · 欠落の可能性があります。')))
    if (url.checked || /https?:\/\//i.test(text)) summaryGroup.append(el('p',t('Check links and paths for private information.','リンクやパスの個人情報を確認してください。')))

    const display = el('pre',text)
    display.tabIndex = 0
    const change = button(t('Change options','設定を変更'),() => showOptions(show))
    change.id = 'change-options'
    const message = el('p')
    message.id = 'copy-status'
    message.setAttribute('role','status')

    const copy = button(t('Copy text','文章をコピー'),async () => {
      try {
        await navigator.clipboard.writeText(text)
        message.textContent = t('Copied.','コピーしました。')
      } catch {
        message.textContent = t('Couldn’t copy. Select and copy the preview.',
          'コピーできませんでした。プレビューの文章を選択してコピーしてください。')
      }
    })
    copy.id = 'copy'
    copy.className = 'primary'
    const download = button(t('Save readable file','暗号化せずに保存'),() => {
      const a = el('a')
      const json = config.format === 'json'
      a.download = 'yomiiro-study.'+(json ? 'json':'md')
      const href = URL.createObjectURL(new Blob([text],{type:json ? 'application/json':'text/markdown'}))
      a.href = href
      a.click()
      setTimeout(() => URL.revokeObjectURL(href),30000)
    })
    download.id = 'download'
    const cancelPreview = button(t('Cancel','キャンセル'),() => dialog.close())

    previewPane.replaceChildren(summaryGroup,display,line(change),message)
    fields.hidden = true
    previewPane.hidden = false
    footer.replaceChildren(copy,download,cancelPreview)
    heading.focus()
  }

  body.append(fields,previewPane)
  open(footer,target,true)
}
