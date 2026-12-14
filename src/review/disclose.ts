import { plan, type Options } from './export'
import { templates } from './prompts'
import { button,dialog,dropdown,el,input,label,line,modal,t } from './ui'
import type { Catalog } from './catalog'

type Selection = {
  selected:Set<string>, docs:Set<string>, notes:Set<string>, results:string[], current?:string
}

export function disclose(c:Catalog,s:Selection) {
  const {body,open} = modal(t('Review an export','出力を確認'))
  const fields = el('div')
  const ready = el('div')
  ready.setAttribute('aria-live','polite')
  const target = dropdown(fields,t('Include','対象'),[
    ['selected',t('Checked passages or documents','選択した項目または文書')],
    ['filtered',t('All matching highlights','絞り込んだハイライト')],
    ['current',t('All from current document','現在の文書のすべて')],
    ['library',t('Entire library of highlights','全ハイライト')],
  ],s.selected.size || s.docs.size || s.notes.size ? 'selected':'filtered')
  const format = dropdown(fields,t('Format','形式'),[
    ['markdown','Markdown'],['json','JSON · v1'],['ai',t('Copy for AI','AI 用プロンプト')],
  ])
  const scope = dropdown(fields,t('Source context','出典の範囲'),[
    ['quote',t('Quote only','引用のみ')],['paragraph',t('Paragraph','段落')],
    ['section',t('Section from snapshot','保存した節')],['custom',t('Custom surroundings','前後を指定')],
    ['full',t('Full saved document','保存した本文全体')],
  ],'paragraph')
  const radius = input('number','32')
  radius.min = '0'
  radius.max = '2048'
  const context = label(t('Characters per side · 0–2048','前後の文字数 · 0–2048'),radius)
  const options = el('div')
  options.className = 'line'
  function toggle(key:string,text:string) {
    const box = input('checkbox')
    box.id = 'include-'+key
    options.append(label(text,box))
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
  const ai = el('div')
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
  fields.append(context,options,ai,el('small',t('Explicitly checked document notes included in every scope · ',
    '全範囲に含む選択済み文書メモ · ')+s.notes.size))
  function invalidate() {
    ready.replaceChildren()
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
      ready.append(el('p',t('No matching items. Check the scope.','該当なし。範囲を確認してください。')))
      return
    }
    const config:Options = { format:format.value as Options['format'],scope:scope.value as Options['scope'],
      radius:scope.value === 'custom' ? radius.valueAsNumber : 0,title:title.checked,url:url.checked,
      location:location.checked,annotations:annotations.checked,date:date.checked,status:status.checked,
      tags:tags.checked,instructions:instructions.checked,prompt:task.value,language:language.value,guidance:prefs?.guidance }
    let result
    try { result = plan(c,ids,s.notes,config) }
    catch {
      ready.append(el('p',t('Check length or narrow the selection. No output generated.',
        '長さまたは範囲を確認してください。出力はありません。')))
      return
    }
    if (result.gaps) {
      ready.append(el('p',result.gaps+t(' ranges lack reliable context. Reopen the source and save a snapshot, or choose quote only.',
        ' 件の文脈が不足しています。本文を再保存するか引用のみを選んでください。')))
      return
    }
    const { text,tokens,count } = result
    ready.append(el('h3',count+t(' items · about ',' 件 · 約 ')+tokens+t(' tokens',' トークン')))
    if (tokens > 8000) ready.append(el('strong',t('Large output. Check the destination limit.','大きな出力です。上限を確認してください。')))
    if (result.partial) ready.append(el('p',t('Partial snapshot · Some content may be missing.','部分保存 · 欠落の可能性があります。')))
    if (url.checked || /https?:\/\//i.test(text)) ready.append(el('p',t('Check links and paths for private information.','リンクやパスの個人情報を確認してください。')))
    ready.append(el('p',t('Readable output. Check for sensitive text and misleading instructions. Clipboard history and synced folders may retain copies.',
      '暗号化されません。機密情報や誤誘導に注意してください。履歴や同期先にコピーが残る場合があります。')))
    const display = el('pre',text)
    display.tabIndex = 0
    const message = el('p')
    const copy = button(t('Copy preview','プレビューをコピー'),async () => {
      try {
        await navigator.clipboard.writeText(text)
        message.textContent = t('Copied.','コピーしました。')
      } catch { message.textContent = t('Copy unavailable. Select the text manually.','手動でコピーしてください。') }
    })
    const download = button(t('Save readable file','平文で保存'),() => {
      const a = el('a')
      const json = config.format === 'json'
      a.download = 'yomiiro-study.'+(json ? 'json':'md')
      const href = URL.createObjectURL(new Blob([text],{type:json ? 'application/json':'text/markdown'}))
      a.href = href
      a.click()
      setTimeout(() => URL.revokeObjectURL(href),30000)
    })
    copy.id = 'copy'
    download.id = 'download'
    ready.append(display,line(copy,download),message)
    display.focus()
  }
  const show = button(t('Preview exact text','出力をプレビュー'),preview)
  show.id = 'preview'
  show.className = 'primary'
  body.append(fields,ready)
  open(line(show,button(t('Cancel','キャンセル'),() => dialog.close())),target,true)
}
