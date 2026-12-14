import { t, labels, types } from './labels'

const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const tools = el('tools') as HTMLFieldSetElement
const records = el('records') as HTMLSelectElement
const choice = el('choice') as HTMLSelectElement
const message = (text: string) => { el('status').textContent = text }
const cancel = el('cancel')
const preview = el('preview')
let worker: Worker
let revision = ''
let timer: number | undefined

document.documentElement.lang = navigator.language.startsWith('ja') ? 'ja' : 'en'
for (const [id, value] of Object.entries(labels)) el(id).textContent = value
document.title = labels.heading + ' · Yomiiro'
choice.add(new Option(t('Choose a resolution', '選択してください'), ''))
choice.add(new Option(t('Keep local edits', 'ローカルを優先'), 'keep'))
choice.add(new Option(t('Replace conflicts with imported edits', '取り込む項目を優先'), 'replace'))
choice.add(new Option(t('Copy the entire incoming set', '取り込む項目全体をコピー'), 'copy'))

type Summary = { id: string, type: keyof typeof types, title?: string }
const describe = (r: Summary) => types[r.type] + ' · ' + (r.title || r.id.slice(-12))
const clearInputs = () => {
  for (const field of document.querySelectorAll('input')) field.value = ''
}

function start(status = '') {
  clearTimeout(timer)
  worker?.terminate()
  clearInputs()
  preview.hidden = cancel.hidden = tools.disabled = true
  tools.hidden = false
  records.replaceChildren()
  el('conflicts').replaceChildren()
  el('counts').textContent = ''
  worker = new Worker('recovery-worker.js')
  worker.onerror = () => {
    tools.disabled = true
    message(t('Recovery unavailable. Reload the page.', '再読み込みしてください。'))
  }
  worker.onmessage = ({ data }) => {
    if (data.result === 'list') {
      for (const row of data.rows as Summary[]) {
        if (row.type !== 'segment') records.add(new Option(describe(row), row.id))
      }
      revision = data.revision
      input('remove').disabled = !records.length
      tools.disabled = false
      message(status || t('Local records', 'ローカルの項目数') + ' · ' + data.rows.length)
    } else if (data.result === 'backup') {
      const url = URL.createObjectURL(new Blob([data.bytes], { type: 'application/octet-stream' }))
      const a = document.createElement('a')
      a.download = 'yomiiro.yomiiro'
      a.href = url
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
      start(t('Encrypted file prepared. Check your downloads.', '暗号化しました。ダウンロードを確認してください。'))
    } else if (data.result === 'preview') {
      tools.hidden = true
      preview.hidden = false
      el('counts').textContent = [
        [t('Total', '合計'), data.total], [t('New', '追加'), data.additions],
        [t('Unchanged', '変更なし'), data.skipped], [t('Conflicts', '競合'), data.conflicts.length],
      ].map(([name, n]) => name + ' ' + n).join(' · ')
      for (const row of data.conflicts as Summary[]) {
        const item = document.createElement('li')
        item.textContent = describe(row)
        el('conflicts').append(item)
      }
      el('resolution').hidden = !data.conflicts.length
      choice.value = ''
      input('apply').disabled = !!data.conflicts.length
      timer = window.setTimeout(() => start(t('Preview expired.', '有効期限切れです。')), 300000)
      message(t('Nothing has been changed.', '変更はまだありません。'))
      cancel.focus()
    } else {
      const messages: Record<string, string> = {
        restored: t('Restore complete.', '復元しました。'),
        unchanged: t('No changes needed.', '変更はありません。'),
        deleted: t('Deleted locally. Independent copies remain.', '削除しました。別のコピーは残ります。'),
      }
      start(messages[data.result] ?? t('Operation failed. Check the password, file, size or current library and retry.',
        '失敗しました。パスワード、ファイル、サイズ、現在のデータを確認してください。'))
    }
  }
  worker.postMessage({ op: 'list' })
}

function run(command: object, cancellable = false) {
  clearTimeout(timer)
  tools.disabled = true
  cancel.hidden = !cancellable
  preview.hidden = true
  message(t('Working locally…', 'ローカルで処理中…'))
  worker.postMessage(command)
  clearInputs()
}
el('backup').onclick = () => {
  const password = input('password').value
  if (!password || password !== input('repeat').value) {
    clearInputs()
    return message(t('Enter matching passwords.', '同じパスワードを入力してください。'))
  }
  run({ op: 'backup', password }, true)
}
el('inspect').onclick = () => {
  const file = input('file').files?.[0]
  const password = input('unlock').value
  if (!file || !password) return message(t('Choose a file and enter a password.', 'ファイルとパスワードが必要です。'))
  run({ op: 'inspect', file, password }, true)
}
choice.onchange = () => { input('apply').disabled = !choice.value }
el('apply').onclick = () => run({ op: 'apply', choice: choice.value || undefined })
cancel.onclick = () => start(t('Cancelled.', 'キャンセルしました。'))
el('remove').onclick = () => {
  if (confirm(t('Delete this record and dependent notes and marks?', '関連するメモと印も削除しますか？'))) {
    run({ op: 'delete', revision, id: records.value })
  }
}
async function revoke(op: 'reset' | 'revokeGrants') {
  tools.disabled = true
  const ok = await chrome.runtime.sendMessage({ op }).catch(() => false)
  tools.disabled = false
  return ok
}
el('reset').onclick = async () => {
  if (confirm(t('Remove site permissions and exclusions?', '権限と除外を削除しますか？'))) {
    const ok = await revoke('reset')
    message(ok ? t('Permissions reset.', '権限をリセットしました。') : t('Check Chrome permissions.', 'Chrome の権限を確認してください。'))
  }
}
el('clear').onclick = async () => {
  if (!confirm(t('Erase all local records, permissions and settings? Saved copies remain.',
    'データ、許可、設定を消去しますか？保存済みコピーは残ります。'))) return
  const expected = revision
  if (await revoke('revokeGrants')) run({ op: 'clear', revision: expected })
  else message(t('Check Chrome permissions before erasing.', '消去前に権限を確認してください。'))
}
const updates = new BroadcastChannel('library-revision')
updates.onmessage = () => start(t('Library changed. Review again.', 'データが変更されました。再確認してください。'))
addEventListener('pagehide', () => { clearInputs(); worker.terminate() })
addEventListener('pageshow', event => { if (event.persisted) start() })
start()
