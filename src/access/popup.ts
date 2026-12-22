import { t, uiLocale } from '../copy'
import { localPdfUrl, pdfTabUrl } from '../pdf/reopen'
import { allSites, files, pattern, readiness, type Command, type Policy } from './policy'

document.documentElement.lang = uiLocale()
const el = (id: string) => document.getElementById(id)!
const send = (msg: Command) => chrome.runtime.sendMessage(msg)
const settings = el('settings') as HTMLDetailsElement
const denied = t('accessDidntChange')
const activeTab = async () => (await chrome.tabs.query({ active:true,currentWindow:true }))[0]
let revision = 0
let pending = false

el('heading').textContent = t('canIHighlightHere')
el('more').textContent = t('accessSettings')
el('preview').textContent = t('siteAccessIsOptional')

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

// Check only the top document type. Never fetch the URL to identify a PDF.
async function isWebPdf(tabId:number) {
  try {
    const [frame] = await chrome.scripting.executeScript({
      target:{tabId}, world:'ISOLATED', func:() => document.contentType === 'application/pdf',
    })
    return frame?.result === true
  } catch {
    return false
  }
}

async function render(outcome?:string, refocus = false) {
  const version = ++revision
  for (const id of ['options','advanced','footer']) el(id).replaceChildren()
  el('site').hidden = true
  settings.hidden = true
  if (!outcome) describe(t('checkingAccess'))
  try {
    const tab = await activeTab()
    const url = tab?.url ?? ''
    const parsed = URL.parse(url)
    let pdf = pdfTabUrl(url)
    const host = pattern(url)
    let [state, singleKey]: [Policy & { origins:string[] },boolean] =
      await Promise.all([send({ op:'status' }),send({ op:'singleKey' })])
    const direct = tab?.id != null && host && host !== files && !state.paused &&
      !state.excluded.includes(host) && await isWebPdf(tab.id)
    if (direct && parsed) pdf = parsed
    const current = await activeTab()
    if (version !== revision) return
    if (tab?.id !== current?.id || url !== (current?.url ?? '')) return render(outcome,refocus)
    if (!state?.origins) throw new Error()
    const location = host === files ? t('localFiles') : parsed?.hostname
    el('site').textContent = location ?? ''
    el('site').hidden = !location
    settings.hidden = false
    const request = (origins:string[]) => chrome.permissions.request({ origins })
    const open = (page:string) => chrome.tabs.create({ url:chrome.runtime.getURL(page),openerTabId:tab?.id })
    const library = t('openLibrary')
    const resume = t('resumeHighlighting')
    const remove = t('removeSiteExclusion')
    const pause = () => send({ op:'pause',value:!state.paused })
    const exclude = (host:string,value:boolean) => send({ op:'exclude',host,value })
    const excluded = host != null && state.excluded.includes(host)
    const broad = allSites.some(site => state.origins.includes(site))
    let description: string
    if (pdf) {
      const local = pdf.protocol === 'file:'
      const canReopen = tab?.id != null && !!localPdfUrl(url) && state.origins.includes(files)
      description = t(direct ? 'directPdf' : canReopen ? 'reopenLocalPdf' : local ? 'reopenLocalPdfWithPicker' : 'reopenWebPdf')
      action('options',t('reopenPdf'),async () => {
        if (direct && await chrome.runtime.sendMessage({op:'reopenWebPdf',tab:tab.id,url})) return true
        if (canReopen && await chrome.runtime.sendMessage({op:'reopenLocalPdf',tab:tab.id,url})) return true
        return open(local ? 'pdf.html' : 'pdf.html#downloaded-copy')
      },false)
    } else switch (readiness(state,url,state.origins)) {
      case 'paused':
        description = t('highlightingIsPaused')
        action('options',resume,pause)
        break
      case 'excluded':
        description = t('thisSiteIsExcluded')
        action('options',remove,() => exclude(host!,false))
        break
      case 'ungranted':
        description = t('allowsHighlightingOnThisHttps')
        action('options',t('allowThisSite'),() => request([host!]))
        break
      case 'ready':
        description = t('readyToHighlight')
        action('options',t('openReadingPanel'),async () => {
          await chrome.sidePanel.open({ windowId:tab!.windowId })
          window.close()
          return true
        },false)
        break
      case 'local':
        description = t('forLocalHtmlAlsoAllow')
        action('options',el('more').textContent!,async () => {
          settings.open = true
          el('more').focus()
          return true
        },false)
        break
      case 'unsupported':
        description = t('highlightingIsntAvailableHereAdd')
        action('options',library,() => open('library.html'),false)
        break
    }
    describe(description,outcome)
    action('footer',library,() => open('library.html'),false)
    action('footer',t('openAPdf'),() => open('pdf.html'),false)
    action('footer',t('localRecovery'),() => open('recovery.html'),false)
    if (host && host !== files) {
      action('advanced',excluded ? remove : t('excludeThisSite'),() => exclude(host,!excluded))
      if (!excluded && !state.paused) {
        action('advanced',t('checkThisTabOnce'),() => send({ op:'temporary' }))
        const note = document.createElement('small')
        note.textContent = t('thisChecksAccessItDoesnt')
        el('advanced').append(note)
      }
    }
    if (direct && host && parsed && !state.autoPdf?.includes(parsed.origin)) {
      action('advanced',t('enableAutoPdf',{site:parsed.origin}),async () => {
        if (!broad && !state.origins.includes(host) && !await request([host])) return false
        return send({op:'autoPdf',origin:parsed.origin,value:true})
      })
      const help = document.createElement('small')
      help.textContent = t('autoPdfHelp')
      el('advanced').append(help)
    }
    for (const origin of state.autoPdf ?? [])
      action('advanced',t('disableAutoPdf',{site:origin}),() => send({op:'autoPdf',origin,value:false}))
    action('advanced',state.paused ? resume : t('pauseEverywhere'),pause)
    action('advanced',broad ? t('revokeAllSitesAccess') :
      t('allowAllHttpsSites'),
    () => broad ? send({ op:'revoke',host:'all' }) : request(allSites))
    for (const site of state.origins.filter(site => !allSites.includes(site)))
      action('advanced',t('revokeSite',{site}),() => send({ op:'revoke',host:site }))
    for (const site of state.excluded.filter(site => site !== host))
      action('advanced',t('removeSiteExclusionAccess',{site}),() => exclude(site,false))
    const localHelp = document.createElement('small')
    localHelp.textContent = t('localHtmlRequiresASeparate')
    el('advanced').append(localHelp)
    if (!state.origins.includes(files)) action('advanced',t('requestLocalHtmlAccess'),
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
    shortcuts.append(checkbox,t('singleKeyTagShortcuts'))
    const help = document.createElement('small')
    help.textContent = t('setTheYomiiroActionShortcut')
    el('advanced').append(shortcuts,help)
  } catch {
    if (version !== revision) return
    describe(t('couldntCheckAccess'))
    action('options',t('retry'),() => render(undefined,true).then(() => true),false)
  }
  if (refocus) (el('options').querySelector('button') ?? el('more')).focus()
}

chrome.tabs.onActivated.addListener(() => { if (!pending) void render() })
chrome.tabs.onUpdated.addListener((_,change,tab) => {
  if (tab.active && (change.url || change.status === 'loading') && !pending) void render()
})
void render()
