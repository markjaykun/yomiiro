import { t, uiLocale } from '../copy'
import type { Swatch } from './protocol'

const editor = 'input,textarea,select,[contenteditable],[role="textbox"]'
const sameRange = (a:Range,b:Range) => a.compareBoundaryPoints(Range.START_TO_START,b) === 0 &&
  a.compareBoundaryPoints(Range.END_TO_END,b) === 0

export function toolbar(
  save:(index:number,bare:boolean) => Promise<unknown>, identify:(range?:Range) => string | null,
  options:{signal?:AbortSignal, mount?:HTMLElement, failure?:string, showTitle?:boolean, avoid?:HTMLElement} = {},
) {
  const host = document.createElement('div')
  host.lang = uiLocale()
  const shadow = host.attachShadow({ mode:'closed' })
  const statusHost = document.createElement('span')
  statusHost.lang = host.lang
  statusHost.style.setProperty('all','initial','important')
  statusHost.style.setProperty('position','fixed','important')
  statusHost.style.setProperty('width','1px','important')
  statusHost.style.setProperty('height','1px','important')
  statusHost.style.setProperty('overflow','hidden','important')
  const status = document.createElement('span')
  status.setAttribute('role','status')
  statusHost.attachShadow({ mode:'closed' }).append(status)
  const mount = options.mount ?? document.documentElement
  const listener = {signal:options.signal}
  const captureListener = {...listener,capture:true}
  mount.append(statusHost)
  const bar = document.createElement('div')
  bar.setAttribute('role','group')
  bar.setAttribute('aria-label',t('saveHighlight'))
  if (options.showTitle) bar.className = 'titled'
  const css = new CSSStyleSheet()
  css.replaceSync(`
    :host {all:initial!important;position:fixed!important;z-index:2147483647!important}
    * {box-sizing:border-box;min-width:0}
    [hidden] {display:none!important}
    [role=group] {color-scheme:light dark;--ink:light-dark(#183e36,#e0efea);
      --surface:light-dark(#fffefb,#1e302c);--outline:light-dark(#637c72,#829e94);
      --accent:light-dark(#17624f,#92e6c6);--soft:light-dark(#e4eee5,#27483e);
      color:var(--ink);background:var(--surface);border:1px solid var(--outline);border-radius:12px;
      box-shadow:0 4px 16px #0004;padding:8px;display:flex;flex-direction:column;gap:4px;
      overflow-wrap:anywhere;
      font:14px/20px system-ui,-apple-system,BlinkMacSystemFont,"Hiragino Sans","Yu Gothic",Meiryo,"Noto Sans CJK JP",sans-serif}
    .palette {overflow:auto;min-height:0;padding:4px}
    .grid {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
    .actions {display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px}
    button {cursor:pointer;min-width:36px;min-height:36px;padding:4px;border:1px solid var(--outline);
      border-radius:8px;background:var(--surface);color:inherit;font:inherit;font-weight:600;overflow-wrap:anywhere}
    @media (any-pointer:coarse) { button {min-width:44px;min-height:44px;touch-action:manipulation} }
    button:hover {background:var(--soft)}
    button:focus-visible {outline:2px solid var(--accent);outline-offset:2px;position:relative;z-index:1}
    .swatch {border-bottom:4px solid var(--color)}
    .hint {display:block;font-size:13px}
    .title {padding-inline:4px;font-weight:700}
    .titled {container-type:inline-size}
    .titled button {min-height:44px}
    .titled .swatch {word-break:keep-all;overflow-wrap:normal;overflow:hidden;text-overflow:ellipsis}
    :host(.pass-through) {pointer-events:none!important}
    :host(.pass-through) .actions button {pointer-events:auto}
    @container (max-width:300px) {
      .grid {grid-template-columns:repeat(2,minmax(0,1fr))}
    }
    @media(forced-colors:active) {
      [role=group] {--surface:Canvas;--ink:CanvasText;--outline:ButtonText;--accent:Highlight;--soft:ButtonFace}
      button {background:ButtonFace;color:ButtonText}
    }
  `)
  const positionRule = css.cssRules.length
  shadow.adoptedStyleSheets = [css]
  shadow.append(bar)
  let palette:Swatch[] = []
  let singleKey = false
  let continuous = -1
  let choosing = false
  let busy = false
  let generation = 0
  let focusFrom:HTMLElement | undefined
  let drag:{ x:number,y:number } | undefined
  let candidate:{ range:Range, signature:string, keyboard:boolean, collapsed:boolean } | undefined
  let anchor:Range | undefined

  function close(restore = true, message = '') {
    generation++
    continuous = -1
    choosing = false
    candidate = undefined
    anchor = undefined
    if (options.avoid) mount.style.removeProperty('--palette-min-height')
    const focused = document.activeElement === host
    host.remove()
    if (restore && focused && focusFrom?.isConnected) focusFrom.focus({ preventScroll:true })
    focusFrom = undefined
    status.textContent = message
  }
  options.signal?.addEventListener('abort',() => {
    close(false)
    statusHost.remove()
  },{once:true})
  if (options.avoid) {
    let pending = 0
    const observer = new ResizeObserver(() => {
      if (!pending && host.isConnected) pending = requestAnimationFrame(() => {
        pending = 0
        position()
      })
    })
    observer.observe(mount)
    options.signal?.addEventListener('abort',() => {
      observer.disconnect()
      cancelAnimationFrame(pending)
    },{once:true})
  }
  function position() {
    if (!host.isConnected) return
    const viewport = document.compatMode === 'BackCompat' ? document.body : document.documentElement
    const width = Math.min(viewport?.clientWidth ?? innerWidth,innerWidth)
    const height = Math.min(viewport?.clientHeight ?? innerHeight,innerHeight)
    const well = options.avoid ? mount.getBoundingClientRect() : undefined
    const minLeft = Math.max(0,well?.left ?? 0) + 8
    const maxRight = Math.min(width,well?.right ?? width) - 8
    bar.style.width = Math.max(0,Math.min(420,maxRight-minLeft)) + 'px'
    bar.style.maxHeight = Math.max(0,height-16) + 'px'
    const rect = (options.avoid ? anchor : candidate?.range)?.getBoundingClientRect()
    const left = Math.max(minLeft,Math.min(rect?.left ?? minLeft,maxRight-host.offsetWidth))
    let top:number
    let hidden = false
    if (well && options.avoid && rect) {
      const minTop = Math.max(0,well.top,options.avoid.getBoundingClientRect().bottom) + 8
      const maxBottom = height - 8
      const below = Math.max(minTop,rect.bottom + 8)
      const above = Math.min(maxBottom,rect.top - 8)
      const belowSpace = maxBottom - below
      const aboveSpace = above - minTop
      const naturalHeight = host.offsetHeight
      const placeBelow = belowSpace >= naturalHeight || (aboveSpace < naturalHeight && belowSpace >= aboveSpace)
      const space = placeBelow ? belowSpace : aboveSpace
      const offscreen = rect.bottom <= minTop - 8 || rect.top >= maxBottom || space < 100
      if (offscreen && continuous >= 0 && !candidate) {
        top = Math.max(8,options.avoid.getBoundingClientRect().bottom + 8)
        bar.style.maxHeight = Math.max(0,maxBottom - top) + 'px'
      } else {
        bar.style.maxHeight = Math.max(0,space) + 'px'
        top = placeBelow ? below : above - host.offsetHeight
        hidden = offscreen
        if (!hidden) mount.style.setProperty('--palette-min-height',Math.ceil(top + host.offsetHeight + 8 - well.top) + 'px')
      }
    } else {
      const above = (rect?.top ?? 0) - host.offsetHeight - 8
      top = Math.max(8,Math.min(height-host.offsetHeight-8,above >= 8 ? above : (rect?.bottom ?? 0)+8))
    }
    if (css.cssRules.length > positionRule) css.deleteRule(positionRule)
    css.insertRule(':host{left:' + left + 'px!important;top:' + top + 'px!important' +
      (hidden ? ';visibility:hidden!important' : '') + '}',positionRule)
  }
  function button(parent:HTMLElement,label:string,action:() => void,focus = false) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = label
    if (!focus) b.onmousedown = e => e.preventDefault()
    b.onclick = e => { if (e.isTrusted && !busy) action() }
    parent.append(b)
    return b
  }
  function show(message?:string, focusIndex?:number) {
    host.classList.toggle('pass-through',!!options.avoid && continuous >= 0 && !candidate)
    bar.replaceChildren()
    const scroll = document.createElement('div')
    scroll.className = 'palette'
    const grid = document.createElement('div')
    grid.className = 'grid'
    scroll.append(grid)
    const more = document.createElement('div')
    more.className = 'grid'
    more.id = 'more-tags'
    more.hidden = true
    if (choosing || message || continuous >= 0) {
      const label = document.createElement('div')
      label.textContent = message ?? (choosing ? t('chooseATagToKeep') :
        t('usingTag',{name:palette[continuous]!.name}))
      bar.append(label)
    } else if (options.showTitle) {
      const title = document.createElement('div')
      title.className = 'title'
      title.textContent = t('saveHighlight')
      bar.append(title)
    }
    let focus:HTMLButtonElement | undefined
    if (!message) {
      palette.forEach(({name,color,key},i) => {
        if (continuous >= 0 && i !== continuous) return
        const b = button(i < 6 || continuous >= 0 ? grid : more,name,() => {
          if (choosing) {
            continuous = i
            choosing = false
          }
          void capture(i)
        })
        b.className = 'swatch'
        b.style.setProperty('--color',color)
        if (singleKey && key) {
          const hint = document.createElement('span')
          hint.className = 'hint'
          hint.textContent = key
          b.append(hint)
          b.setAttribute('aria-label',t('tagWithShortcut',{name,key}))
        }
        if (i === focusIndex) focus = b
      })
      if (palette.length > 6 && continuous < 0) {
        const toggle = button(scroll,t('moreTags'),() => {
          more.hidden = !more.hidden
          toggle.setAttribute('aria-expanded',String(!more.hidden))
          position()
        },true)
        toggle.setAttribute('aria-controls',more.id)
        toggle.setAttribute('aria-expanded','false')
        scroll.append(more)
      }
      bar.append(scroll)
    }
    const actions = document.createElement('div')
    actions.className = 'actions'
    if (!choosing && !message && continuous < 0) button(actions,t('keepColor'),() => {
      choosing = true
      show(undefined,document.activeElement === host ? 0 : undefined)
    })
    const exit = button(actions,continuous >= 0 ? t('end') : t('close'),() => close())
    bar.append(actions)
    if (!host.isConnected) mount.append(host)
    position()
    if (focus) focus.focus({ preventScroll:true })
    else if (focusIndex !== undefined) exit.focus({ preventScroll:true })
  }
  function exact(restore:boolean) {
    if (!candidate || !host.isConnected || !host.checkVisibility({ opacityProperty:true,visibilityProperty:true }) ||
        candidate.signature !== identify(candidate.range)) return false
    const selection = getSelection()
    if (!selection) return false
    if (!selection.isCollapsed) return selection.rangeCount === 1 &&
      sameRange(candidate.range,selection.getRangeAt(0)) && candidate.signature === identify()
    if (!restore || document.activeElement !== host || !candidate.collapsed) return false
    selection.removeAllRanges()
    selection.addRange(candidate.range.cloneRange())
    return candidate.signature === identify()
  }
  async function capture(index:number,bare = false) {
    if (busy) return
    const stale = t('selectionChangedSelectTheText')
    if (!exact(!bare)) { close(true,stale); return }
    const name = palette[index]!.name
    const version = generation
    busy = true
    bar.setAttribute('aria-busy','true')
    status.textContent = t('savingHighlight')
    try {
      const result = await save(index,bare)
      if (generation !== version) return
      if (result === 'overlap') {
        const focused = document.activeElement === host
        continuous = -1
        candidate = undefined
        const message = t('openTheReadingPanelTo')
        status.textContent = message
        show(message,focused ? -1 : undefined)
      } else if (result !== true) close(true,options.failure ?? stale)
      else {
        const saved = t('savedAsTag',{name})
        if (continuous < 0) close(true,saved)
        else {
          const focused = document.activeElement === host
          status.textContent = saved
          if (options.avoid) candidate = undefined
          show(undefined,focused ? continuous : undefined)
        }
      }
    } catch { if (generation === version) close(true,options.failure ?? stale) }
    finally { busy = false; bar.removeAttribute('aria-busy') }
  }
  function offer(keyboard:boolean, commit = false) {
    if (busy) return
    const selection = getSelection()
    const signature = palette.length && identify()
    if (!signature || !selection || selection.rangeCount !== 1) {
      candidate = undefined
      if (continuous < 0) close(false)
      return
    }
    const announced = candidate?.keyboard
    candidate = { range:selection.getRangeAt(0).cloneRange(),signature,keyboard,collapsed:false }
    if (options.avoid) {
      anchor = candidate.range
      if (keyboard) {
        const clearance = anchor.getBoundingClientRect().top - options.avoid.getBoundingClientRect().bottom - 8
        if (clearance < 0) window.scrollBy({top:clearance,behavior:'instant'})
      }
    }
    if (keyboard && !announced) status.textContent = t('highlightActionsAvailablePressTab')
    show()
    if (commit && continuous >= 0) void capture(continuous)
  }
  addEventListener('scroll',position,captureListener)
  addEventListener('resize',position,listener)
  // Native touch handles adjust the selection after pointerup or pointercancel.
  // Only offer the palette here. A change of selection must never save by itself.
  let touchUntil = 0
  mount.addEventListener('pointerdown',e => {
    if (e.isTrusted && e.target !== host)
      touchUntil = e.pointerType === 'touch' || e.pointerType === 'pen' ? performance.now()+3000 : 0
  },captureListener)
  document.addEventListener('selectionchange',() => {
    if (performance.now() < touchUntil && !busy && !getSelection()?.isCollapsed) offer(false)
  },listener)
  document.addEventListener('selectionchange',() => {
    if (!candidate || busy) return
    const selection = getSelection()
    if (selection && !selection.isCollapsed && selection.rangeCount === 1 &&
        sameRange(candidate.range,selection.getRangeAt(0))) return
    if (selection?.isCollapsed && document.activeElement === host && !candidate.collapsed &&
        (!selection.anchorNode || (candidate.range.isPointInRange(selection.anchorNode,selection.anchorOffset) &&
          selection.anchorNode.isConnected))) {
      candidate.collapsed = true
      return
    }
    candidate = undefined
    if (continuous < 0 && !choosing) close(false)
  },listener)
  addEventListener('pointerdown',e => {
    drag = e.isTrusted && e.button === 0 && e.target !== host ? { x:e.clientX,y:e.clientY } : undefined
    if (drag && !busy) {
      candidate = undefined
      if (continuous < 0) close(false)
    }
  },captureListener)
  addEventListener('pointercancel',() => { drag = undefined },captureListener)
  addEventListener('pointerup',e => {
    if (drag && e.isTrusted && e.target !== host && Math.hypot(e.clientX-drag.x,e.clientY-drag.y) >= 3)
      offer(false,true)
    drag = undefined
  },captureListener)
  addEventListener('dblclick',e => {
    if (e.isTrusted && e.button === 0 && e.target !== host) offer(false)
  },captureListener)
  addEventListener('keyup',e => {
    if (e.isTrusted && !e.isComposing && e.shiftKey && e.key.startsWith('Arrow') &&
        !(e.altKey && e.ctrlKey) && !e.metaKey && !(e.target instanceof Element && e.target.closest(editor))) offer(true)
  },captureListener)
  addEventListener('keydown',e => {
    if (!e.isTrusted || !host.isConnected || e.isComposing || e.defaultPrevented ||
        (e.target instanceof Element && e.target.closest(editor))) return
    if (e.key === 'Escape') { close(); return }
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat || busy) return
    if (e.key === 'Tab' && candidate?.keyboard && document.activeElement !== host && exact(false)) {
      const first = bar.querySelector('button')
      if (!first) return
      e.preventDefault()
      const active = document.activeElement
      const target = candidate.range.startContainer.parentElement?.closest('[tabindex],a[href]')
      focusFrom = active instanceof HTMLElement && active !== document.body ? active :
        target instanceof HTMLElement ? target : document.body
      first.focus()
      if (candidate) {
        candidate.keyboard = false
        if (getSelection()?.isCollapsed) candidate.collapsed = true
      }
      return
    }
    if (!singleKey || choosing) return
    const index = palette.findIndex(s => s.key === e.key.toLowerCase())
    if (index >= 0 && exact(false)) {
      e.preventDefault()
      void capture(index,true)
    }
  },captureListener)
  shadow.addEventListener('focusout',e => {
    if (!(e instanceof FocusEvent) || (e.relatedTarget instanceof Node && shadow.contains(e.relatedTarget))) return
    queueMicrotask(() => {
      if (document.activeElement === host) return
      if (host.isConnected && !busy && continuous < 0) close(false)
      focusFrom = undefined
    })
  })
  return { host, statusHost, dismiss() { close() }, clear() { close(); palette = []; singleKey = false }, set(next:Swatch[], keys:boolean) {
    if (keys !== singleKey || JSON.stringify(next) !== JSON.stringify(palette)) close()
    palette = next
    singleKey = keys
  } }
}
