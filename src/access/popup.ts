import { allSites, files, pattern, type Command, type Policy } from './policy'

const ja = navigator.language.startsWith('ja')
document.documentElement.lang = ja ? 'ja' : 'en'
const t = (en: string, jp: string) => ja ? jp : en
const el = (id: string) => document.getElementById(id)!
const send = (msg: Command) => chrome.runtime.sendMessage(msg)
const failure = () => { el('message').textContent = t('Access unchanged or unavailable. Reopen to check.', 'アクセス状態を再確認してください。') }

function button(container: string, label: string, action: () => Promise<unknown>) {
  const b = document.createElement('button')
  b.textContent = label
  b.onclick = async () => {
    try {
      b.disabled = true
      const ok = await action()
      if (!ok) return failure()
      await render()
      if (container !== 'footer') el('message').textContent = t('Access updated.', '権限を更新しました。')
    } catch { failure() }
    finally { b.disabled = false }
  }
  el(container).append(b)
}

async function render() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  const host = pattern(tab?.url ?? '')
  const state: Policy & { origins: string[] } = await send({ op: 'status' })
  if (!state?.origins) return failure()
  for (const id of ['options', 'advanced', 'footer']) el(id).replaceChildren()
  if (tab) button('footer', t('Open reading panel', '読書パネルを開く'), async () => {
    await chrome.sidePanel.open({ windowId: tab.windowId })
    window.close()
    return true
  })
  button('footer', t('Open library', 'ライブラリを開く'), () =>
    chrome.tabs.create({ url:chrome.runtime.getURL('library.html'), openerTabId:tab?.id }))
  button('footer', t('Open saved PDF', '保存済み PDF を開く'), () => chrome.tabs.create({ url:chrome.runtime.getURL('pdf.html') }))
  button('footer', t('Local recovery', 'ローカル復元'), () => chrome.tabs.create({ url: chrome.runtime.getURL('recovery.html') }))
  el('site').textContent = host === files ? t('Local files', 'ローカルファイル')
    : host?.slice(0, -2) ?? t('Site unavailable', '利用できないページ')
  el('message').textContent = t('HTTPS preview · Synthetic data only', 'HTTPS 開発版 · テストデータ専用')
  const broad = allSites.some(s => state.origins.includes(s))
  const request = (origins: string[]) => chrome.permissions.request({ origins })
  if (host && host !== files) {
    const excluded = state.excluded.includes(host)
    if (!state.paused && !excluded && !broad && !state.origins.includes(host)) {
      button('options', t('Check access once', '今回のみ確認'), () => send({ op: 'temporary' }))
      button('options', t('Allow this site · all ports', 'サイトを許可（全ポート）'), () => request([host]))
    }
    button('options', excluded ? t('Remove exclusion', '除外を解除') : t('Exclude this site', 'このサイトを除外'),
      () => send({ op: 'exclude', host, value: !excluded }))
  }
  button('options', state.paused ? t('Resume', '再開') : t('Pause everywhere', 'すべて一時停止'),
    () => send({ op: 'pause', value: !state.paused }))
  el('more').textContent = t('Permissions and exclusions', '権限と除外')
  button('advanced', broad ? t('Revoke all-sites access', '全サイトの許可を解除')
    : t('Allow all HTTPS sites', 'すべての HTTPS サイトを許可'),
    () => broad ? send({ op: 'revoke', host: 'all' }) : request(allSites))
  for (const site of state.origins.filter(s => !allSites.includes(s))) {
    button('advanced', t('Revoke ', '許可を解除 ') + site, () => send({ op: 'revoke', host: site }))
  }
  for (const site of state.excluded.filter(s => s !== host)) {
    button('advanced', t('Remove exclusion ', '除外を解除 ') + site,
      () => send({ op: 'exclude', host: site, value: false }))
  }
  const note = document.createElement('small')
  note.textContent = t('Local HTML requires a separate grant and Chrome’s Allow access to file URLs switch.',
    'ローカル HTML には個別の許可と Chrome の「ファイルの URL へのアクセスを許可する」が必要です。')
  el('advanced').append(note)
  if (!state.origins.includes(files)) button('advanced', t('Request local HTML access', 'ローカル HTML の許可を申請'),
    () => request([files]))
}
render().catch(failure)
