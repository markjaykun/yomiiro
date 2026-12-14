import { t, uiLocale } from '../copy'
import { labels, types } from './labels'

const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const tools = el('tools') as HTMLFieldSetElement
const records = el('records') as HTMLSelectElement
const choice = el('choice') as HTMLSelectElement
const applyBtn = el('apply') as HTMLButtonElement
const applyHint = el('apply-hint')
const workActions = el('work-actions')
const cancelWork = el('cancel-work')
const cancelPreview = el('cancel')
const preview = el('preview')
const confirmDialog = el('confirm-dialog') as HTMLDialogElement
const confirmTitle = el('confirm-title')
const confirmScope = el('confirm-scope')
const confirmConsequence = el('confirm-consequence')
const confirmCancel = el('confirm-cancel')
const confirmAccept = el('confirm-accept')
const message = (text: string) => { el('status').textContent = text }

let worker: Worker
let revision = ''
let timer: number | undefined
let pendingFocus: string | undefined
let activeTask: 'backup' | 'inspect' | 'danger' | undefined
let confirmOpener: HTMLElement | undefined
let confirmResolve: ((accepted: boolean) => void) | undefined

document.documentElement.lang = uiLocale()
for (const [id, value] of Object.entries(labels)) el(id).textContent = value
document.title = labels.heading + ' · Yomiiro'
choice.add(new Option(t('chooseAResolution'), ''))
choice.add(new Option(t('keepLocalEdits'), 'keep'))
choice.add(new Option(t('replaceConflictsWithImportedEdits'), 'replace'))
choice.add(new Option(t('copyTheEntireIncomingSet'), 'copy'))

type Summary = { id: string, type: keyof typeof types, title?: string }
const describe = (r: Summary) => types[r.type] + ' · ' + (r.title || r.id.slice(-12))
const clearInputs = () => {
  for (const field of document.querySelectorAll('input')) field.value = ''
}

function updateApplyState(hasConflicts: boolean) {
  const missingChoice = hasConflicts && !choice.value
  applyBtn.disabled = missingChoice
  applyHint.hidden = !missingChoice
  if (missingChoice) applyBtn.setAttribute('aria-describedby', 'apply-hint')
  else applyBtn.removeAttribute('aria-describedby')
}

function confirmDanger(
  trigger: HTMLElement,
  title: string,
  scope: string,
  consequence: string,
  actionLabel: string,
): Promise<boolean> {
  if (confirmDialog.open) return Promise.resolve(false)
  confirmOpener = trigger
  confirmTitle.textContent = title
  confirmScope.textContent = scope
  confirmConsequence.textContent = consequence
  confirmAccept.textContent = actionLabel
  confirmDialog.showModal()
  confirmCancel.focus()
  return new Promise(resolve => { confirmResolve = resolve })
}

function finishConfirm(accepted: boolean, restoreFocus = true) {
  const resolve = confirmResolve
  confirmResolve = undefined
  if (confirmDialog.open) confirmDialog.close()
  resolve?.(accepted)
  if (!accepted && restoreFocus) confirmOpener?.focus()
  confirmOpener = undefined
}

confirmCancel.onclick = () => finishConfirm(false)
confirmAccept.onclick = () => finishConfirm(true)
confirmDialog.oncancel = event => {
  event.preventDefault()
  finishConfirm(false)
}

function start(status = '', focusId?: string) {
  clearTimeout(timer)
  if (confirmDialog.open) finishConfirm(false, false)
  worker?.terminate()
  clearInputs()
  pendingFocus = focusId
  preview.hidden = workActions.hidden = true
  tools.disabled = true
  tools.hidden = false
  records.replaceChildren()
  el('conflicts').replaceChildren()
  el('counts').textContent = ''
  updateApplyState(false)
  worker = new Worker('recovery-worker.js')
  worker.onerror = () => {
    tools.disabled = true
    workActions.hidden = true
    message(t('recoveryUnavailableReloadThePage'))
  }
  worker.onmessage = ({ data }) => {
    if (data.result === 'list') {
      for (const row of data.rows as Summary[]) {
        if (row.type !== 'segment') records.add(new Option(describe(row), row.id))
      }
      revision = data.revision
      input('remove').disabled = !records.length
      tools.disabled = false
      message(status || t('localRecordCount',{count:data.rows.length}))
      if (pendingFocus) {
        const target = document.getElementById(pendingFocus)
        pendingFocus = undefined
        if (target && !target.hasAttribute('disabled') && target.getClientRects().length) target.focus()
      }
    } else if (data.result === 'backup') {
      const url = URL.createObjectURL(new Blob([data.bytes], { type: 'application/octet-stream' }))
      const a = document.createElement('a')
      a.download = 'yomiiro.yomiiro'
      a.href = url
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
      start(t('encryptedFilePreparedCheckYour'), 'backup')
    } else if (data.result === 'preview') {
      workActions.hidden = true
      tools.hidden = true
      preview.hidden = false
      const countsText = t('restoreCounts',{total:data.total,added:data.additions,unchanged:data.skipped,conflicts:data.conflicts.length})
      el('counts').textContent = countsText
      for (const row of data.conflicts as Summary[]) {
        const item = document.createElement('li')
        item.textContent = describe(row)
        el('conflicts').append(item)
      }
      const hasConflicts = data.conflicts.length > 0
      el('resolution').hidden = !hasConflicts
      choice.value = ''
      updateApplyState(hasConflicts)
      timer = window.setTimeout(() => start(
        t('thisPreviewExpiredReviewThe'),
        'inspect',
      ), 300000)
      message(t('noLibraryChangesHaveBeen') + ' ' + countsText)
      el('previewHeading').focus()
    } else {
      const messages: Record<string, string> = {
        restored: t('restoreComplete'),
        unchanged: t('noChangesNeeded'),
        deleted: t('deletedLocallyIndependentCopiesRemain'),
      }
      const returnId = activeTask === 'backup' ? 'backup' : activeTask === 'inspect' ? 'inspect' : 'deleteHeading'
      activeTask = undefined
      start(messages[data.result] ?? t('operationFailedCheckThePassword'), returnId)
    }
  }
  worker.postMessage({ op: 'list' })
}

const origin = crypto.randomUUID()
function run(command: object, cancellable = false, task: 'backup' | 'inspect' | 'danger' = 'danger') {
  clearTimeout(timer)
  activeTask = task
  tools.disabled = true
  workActions.hidden = !cancellable
  preview.hidden = true
  message(t('workingLocally'))
  worker.postMessage({ ...command, origin })
  clearInputs()
}

el('backup').onclick = () => {
  const password = input('password').value
  if (!password || password !== input('repeat').value) {
    clearInputs()
    el('password').focus()
    return message(t('enterMatchingPasswords'))
  }
  run({ op: 'backup', password }, true, 'backup')
}

el('inspect').onclick = () => {
  const file = input('file').files?.[0]
  const password = input('unlock').value
  if (!file || !password) {
    ;(file ? el('unlock') : el('file')).focus()
    return message(t('chooseAFileAndEnter'))
  }
  run({ op: 'inspect', file, password }, true, 'inspect')
}

choice.onchange = () => updateApplyState(!el('resolution').hidden)
applyBtn.onclick = () => run({ op: 'apply', choice: choice.value || undefined }, false, 'inspect')

const handleCancel = () => {
  const returnId = activeTask === 'backup' ? 'backup' : 'inspect'
  activeTask = undefined
  start(t('cancelled'), returnId)
}
cancelWork.onclick = handleCancel
cancelPreview.onclick = handleCancel

el('remove').onclick = async () => {
  const id = records.value
  const expected = revision
  const selectedText = records.selectedOptions[0]?.textContent ?? ''
  if (!id) return
  const ok = await confirmDanger(
    el('remove'),
    labels.remove,
    t('confirmDeletingRecord',{name:selectedText}),
    labels.dangerNotice,
    labels.remove,
  )
  if (ok) run({ op: 'delete', revision: expected, id }, false, 'danger')
}

async function revoke(op: 'reset' | 'revokeGrants') {
  tools.disabled = true
  const ok = await chrome.runtime.sendMessage({ op }).catch(() => false)
  tools.disabled = false
  return ok
}

el('reset').onclick = async () => {
  const ok = await confirmDanger(
    el('reset'),
    labels.reset,
    t('removeSavedSitePermissionsAnd'),
    labels.dangerNotice,
    labels.reset,
  )
  if (!ok) return
  const done = await revoke('reset')
  message(done ? t('permissionsReset') : t('checkChromePermissions'))
  el('reset').focus()
}

el('clear').onclick = async () => {
  const ok = await confirmDanger(
    el('clear'),
    labels.clear,
    t('eraseAllLocalRecordsSite'),
    labels.dangerNotice,
    labels.clear,
  )
  if (!ok) return
  const expected = revision
  if (await revoke('revokeGrants')) run({ op: 'clear', revision: expected }, false, 'danger')
  else {
    message(t('checkChromePermissionsBeforeErasing'))
    el('clear').focus()
  }
}

const updates = new BroadcastChannel('library-revision')
updates.onmessage = ({ data }) => {
  if (data !== origin) start(t('libraryChangedReviewAgain'))
}
addEventListener('pagehide', () => { clearInputs(); worker.terminate() })
addEventListener('pageshow', event => { if (event.persisted) start() })
start()
