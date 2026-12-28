const mac = navigator.platform.startsWith('Mac')
export const enterKeys = mac ? '⌘ Enter' : 'Ctrl+Enter'
const modifier = mac ? 'Meta' : 'Control'

// Only bind inside the relevant extension control. Suppress held keys even
// when focus moves to a new dialog or preview while Enter is still down.
export function onEnter(element:HTMLElement,action:() => void,shift = false) {
  element.addEventListener('keydown',event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey !== shift ||
        event.key !== 'Enter' || !(mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey)) return
    event.preventDefault()
    if (!event.repeat) action()
  })
}

export function shortcut(action:HTMLButtonElement,shift = false) {
  const hint = document.createElement('kbd')
  hint.textContent = (mac ? '⌘' : 'Ctrl+') + (shift ? (mac ? '⇧' : 'Shift+') : '') + 'Enter'
  hint.setAttribute('aria-hidden','true')
  action.append(hint)
  action.setAttribute('aria-keyshortcuts',modifier+(shift ? '+Shift' : '')+'+Enter')
}
