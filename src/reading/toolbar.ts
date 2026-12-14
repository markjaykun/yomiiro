import type { Swatch } from './protocol'

export function toolbar(save: (index: number) => Promise<boolean>, valid: () => boolean) {
  const ja = navigator.language.startsWith('ja')
  const host = document.createElement('div')
  const shadow = host.attachShadow({ mode: 'closed' })
  const bar = document.createElement('div')
  const css = new CSSStyleSheet()
  css.replaceSync(`
    :host {all:initial!important;position:fixed!important;z-index:2147483647!important}
    div {background:#162f2a;padding:6px;border-radius:14px;display:flex;gap:5px;align-items:center;
      box-shadow:0 4px 16px #0004;max-width:90vw;overflow:auto;font:14px system-ui;color:white}
    button {flex:none;cursor:pointer;min-width:32px;height:32px;border:0;border-radius:9px;
      background:#305249;color:white;font:bold 14px system-ui}
    button:focus-visible {outline:2px solid white;outline-offset:1px}
  `)
  const positionRule = css.cssRules.length
  shadow.adoptedStyleSheets = [css]
  shadow.append(bar)
  let palette: Swatch[] = []
  let continuous = -1
  let busy = false
  let drag: { x:number, y:number } | undefined
  const close = () => { continuous = -1; host.remove() }
  function button(label: string, action: () => void) {
    const b = document.createElement('button')
    b.textContent = label
    b.onmousedown = e => e.preventDefault()
    b.onclick = e => { if (e.isTrusted) action() }
    bar.append(b)
    return b
  }
  function show(warning = false) {
    const rect = getSelection()?.rangeCount ? getSelection()!.getRangeAt(0).getBoundingClientRect() : null
    bar.replaceChildren()
    if (warning) bar.append(ja ? 'パネルで確認' : 'Review in panel')
    else {
      palette.forEach(({ color,key },i) => {
        if (continuous >= 0 && continuous !== i) return
        const b = button(key ?? String(i+1), () => capture(i))
        b.setAttribute('aria-label', (ja ? '色 ' : 'Color ') + (i+1) + (key ? ' · ' + key : ''))
        b.style.background = 'linear-gradient(#ffffff99,#ffffff99),' + color
        b.style.color = '#101010'
        b.style.borderBottom = '6px solid ' + color
      })
      if (continuous < 0) button(ja ? '連続' : 'Keep color', () => {
        bar.replaceChildren()
        palette.forEach(({ color, key }, i) => {
          const b = button(key ?? String(i+1), () => { continuous = i; show(); capture(i) })
          b.style.borderBottom = '6px solid ' + color
        })
        button(ja ? '終了' : 'Exit', close)
      })
    }
    button(ja ? '終了' : 'Exit', close)
    if (!host.isConnected) document.documentElement.append(host)
    // Position inside the closed root. The host's important reset overrides
    // ordinary inline coordinates and would otherwise leave the bar offscreen.
    const left = Math.max(4,Math.min(rect?.left ?? 8,innerWidth-host.offsetWidth-8))
    const above = (rect?.top ?? 60) - host.offsetHeight - 8
    const top = continuous >= 0 ? 8 : Math.max(4,Math.min(innerHeight-host.offsetHeight-4,
      above >= 4 ? above : (rect?.bottom ?? 0) + 8))
    if (css.cssRules.length > positionRule) css.deleteRule(positionRule)
    css.insertRule(':host{left:' + left + 'px!important;top:' + top + 'px!important}',positionRule)
  }
  async function capture(index: number) {
    if (busy || !valid()) return
    busy = true
    try {
      if (!await save(index)) { continuous = -1; show(true) }
      else if (continuous < 0) close()
    } catch { close() }
    finally { busy = false }
  }
  function offer() {
    if (!palette.length || !valid()) {
      if (continuous < 0) close()
      return
    }
    if (continuous < 0) show()
    else if (host.isConnected && host.checkVisibility({ opacityProperty: true, visibilityProperty: true })) capture(continuous)
  }
  addEventListener('pointerdown', e => {
    drag = e.isTrusted && e.button === 0 && e.target !== host ? { x:e.clientX, y:e.clientY } : undefined
  }, true)
  addEventListener('pointerup', e => {
    if (drag && e.isTrusted && e.target !== host &&
        (continuous < 0 || Math.hypot(e.clientX-drag.x,e.clientY-drag.y) >= 3)) offer()
    drag = undefined
  }, true)
  addEventListener('keyup', e => {
    if (e.isTrusted && e.shiftKey && e.key.startsWith('Arrow')) offer()
  }, true)
  addEventListener('keydown', e => {
    if (!e.isTrusted || !host.isConnected || e.isComposing) return
    if (e.key === 'Escape') return close()
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
        (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]'))) return
    const index = palette.findIndex(s => s.key === e.key.toLowerCase())
    if (index >= 0 && !e.repeat && valid()) {
      e.preventDefault()
      capture(index)
    }
  }, true)
  return { host, clear() { close(); palette = [] }, set(next: Swatch[]) {
    if (JSON.stringify(next) !== JSON.stringify(palette)) close()
    palette = next
  } }
}
