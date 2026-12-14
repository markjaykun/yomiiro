import { allSites, files, pattern, readiness, type Command, type Policy } from './policy'

const ja = navigator.language.startsWith('ja')
document.documentElement.lang = ja ? 'ja' : 'en'
const t = (en: string, jp: string) => ja ? jp : en
const el = (id: string) => document.getElementById(id)!
const send = (msg: Command) => chrome.runtime.sendMessage(msg)
const settings = el('settings') as HTMLDetailsElement
const denied = t('Access didn’t change.', 'アクセス権限は変更されませんでした。')
const activeTab = async () => (await chrome.tabs.query({ active:true,currentWindow:true }))[0]
let revision = 0
let pending = false

el('heading').textContent = t('Can I highlight here?', 'このページでハイライトできますか？')
el('more').textContent = t('Access settings', 'アクセス設定')
el('preview').textContent = t('HTTPS preview · Synthetic data only', 'HTTPS 開発版 · テストデータ専用')

function action(container:string, label:string, run:() => Promise<unknown>, update = true) {
  const b = document.createElement('button')
  b.textContent = label
  if (container === 'options') b.className = 'primary'
  b.onclick = async () => {
    if (pending) return
    pending = true
    b.setAttribute('aria-busy','true')
    try {
      const result = await run()
      if (update || !result) await render(result ? undefined : denied,true)
    } catch { await render(denied,true) }
    finally {
      pending = false
      b.removeAttribute('aria-busy')
    }
  }
  el(container).append(b)
}

function describe(message:string, detail?:string) {
  el('message').textContent = detail ? message + ' ' + detail : message
}

async function render(outcome?:string, refocus = false) {
  const version = ++revision
  for (const id of ['options','advanced','footer']) el(id).replaceChildren()
  el('site').hidden = true
  settings.hidden = true
  if (!outcome) describe(t('Checking access…','アクセスを確認中…'))
  try {
    const tab = await activeTab()
    const url = tab?.url ?? ''
    const host = pattern(url)
    let [state, singleKey]: [Policy & { origins:string[] },boolean] =
      await Promise.all([send({ op:'status' }),send({ op:'singleKey' })])
    const current = await activeTab()
    if (version !== revision) return
    if (tab?.id !== current?.id || url !== (current?.url ?? '')) return render(outcome,refocus)
    if (!state?.origins) throw new Error()
    const location = host === files ? t('Local files','ローカルファイル') : URL.parse(url)?.hostname
    el('site').textContent = location ?? ''
    el('site').hidden = !location
    settings.hidden = false
    const request = (origins:string[]) => chrome.permissions.request({ origins })
    const open = (page:string) => chrome.tabs.create({ url:chrome.runtime.getURL(page),openerTabId:tab?.id })
    const library = t('Open library','ライブラリを開く')
    const resume = t('Resume highlighting','ハイライトを再開')
    const remove = t('Remove site exclusion','このサイトの除外を解除')
    const pause = () => send({ op:'pause',value:!state.paused })
    const exclude = (host:string,value:boolean) => send({ op:'exclude',host,value })
    const excluded = host != null && state.excluded.includes(host)
    const broad = allSites.some(site => state.origins.includes(site))
    let description: string
    switch (readiness(state,url,state.origins)) {
      case 'paused':
        description = t('Highlighting is paused','ハイライトは一時停止中です')
        action('options',resume,pause)
        break
      case 'excluded':
        description = t('This site is excluded','このサイトは除外されています')
        action('options',remove,() => exclude(host!,false))
        break
      case 'ungranted':
        description = t('Allows highlighting on this HTTPS site, on all ports.',
          'この HTTPS サイトのすべてのポートでハイライトできます。')
        action('options',t('Allow this site','このサイトを許可'),() => request([host!]))
        break
      case 'ready':
        description = t('Ready to highlight','ハイライトできます')
        action('options',t('Open reading panel','読書パネルを開く'),async () => {
          await chrome.sidePanel.open({ windowId:tab!.windowId })
          window.close()
          return true
        },false)
        break
      case 'local':
        description = t('For local HTML, also allow file URL access in Chrome.',
          'ローカル HTML では、Chrome でファイル URL へのアクセスも許可してください。')
        action('options',el('more').textContent!,async () => {
          settings.open = true
          el('more').focus()
          return true
        },false)
        break
      case 'unsupported':
        description = t('Highlighting isn’t available here. Add a document note in the library instead.',
          'このページではハイライトできません。代わりにライブラリで文書メモを追加できます。')
        action('options',library,() => open('library.html'),false)
        break
    }
    describe(description,outcome)
    action('footer',library,() => open('library.html'),false)
    action('footer',t('Open a PDF','PDF を開く'),() => open('pdf.html'),false)
    action('footer',t('Local recovery','ローカル復元'),() => open('recovery.html'),false)
    if (host && host !== files) {
      action('advanced',excluded ? remove : t('Exclude this site','このサイトを除外'),() => exclude(host,!excluded))
      if (!excluded && !state.paused) {
        action('advanced',t('Check this tab once','このタブを一度だけ確認'),() => send({ op:'temporary' }))
        const note = document.createElement('small')
        note.textContent = t('This checks access; it doesn’t allow highlighting.',
          'アクセスを確認するだけで、ハイライトの許可は追加しません。')
        el('advanced').append(note)
      }
    }
    action('advanced',state.paused ? resume : t('Pause everywhere','すべて一時停止'),pause)
    action('advanced',broad ? t('Revoke all-sites access','全サイトの許可を解除') :
      t('Allow all HTTPS sites','すべての HTTPS サイトを許可'),
    () => broad ? send({ op:'revoke',host:'all' }) : request(allSites))
    for (const site of state.origins.filter(site => !allSites.includes(site)))
      action('advanced',t('Revoke ','許可を解除 ') + site,() => send({ op:'revoke',host:site }))
    for (const site of state.excluded.filter(site => site !== host))
      action('advanced',t('Remove exclusion ','除外を解除 ') + site,() => exclude(site,false))
    const localHelp = document.createElement('small')
    localHelp.textContent = t('Local HTML requires a separate grant and Chrome’s Allow access to file URLs switch.',
      'ローカル HTML には個別の許可と Chrome の「ファイルの URL へのアクセスを許可する」が必要です。')
    el('advanced').append(localHelp)
    if (!state.origins.includes(files)) action('advanced',t('Request local HTML access','ローカル HTML の許可を申請'),
      () => request([files]))
    const shortcuts = document.createElement('label')
    const checkbox = document.createElement('input')
    checkbox.type = 'checkbox'
    checkbox.checked = singleKey === true
    checkbox.onchange = async () => {
      if (pending) { checkbox.checked = singleKey; return }
      pending = true
      try {
        if (!await send({ op:'setSingleKey',value:checkbox.checked })) throw new Error()
        singleKey = checkbox.checked
      } catch { checkbox.checked = singleKey; describe(description,denied) }
      finally { pending = false }
    }
    shortcuts.append(checkbox,t('Single-key tag shortcuts','1 キーでタグを選ぶ'))
    const help = document.createElement('small')
    help.textContent = t('Set the Yomiiro action shortcut in Chrome’s extension shortcuts.',
      'Yomiiro を開くキーは Chrome の拡張機能のショートカットで設定できます。')
    el('advanced').append(shortcuts,help)
  } catch {
    if (version !== revision) return
    describe(t('Couldn’t check access.','アクセスを確認できませんでした。'))
    action('options',t('Retry','再試行'),() => render(undefined,true).then(() => true),false)
  }
  if (refocus) (el('options').querySelector('button') ?? el('more')).focus()
}

chrome.tabs.onActivated.addListener(() => { if (!pending) void render() })
chrome.tabs.onUpdated.addListener((_,change,tab) => {
  if (tab.active && (change.url || change.status === 'loading') && !pending) void render()
})
void render()
