import type { Span } from './edit'
import { maxTextUnits, type Block } from './anchors'

type Run = Block & { nodes: Text[] }
const excluded = 'form,input,textarea,button,select,option,script,style,noscript,template,iframe,svg,canvas,object,embed,video,audio,br,hr,[contenteditable],[inert],[hidden],[aria-hidden="true"],[role="textbox"]'
const paragraph = 'p,div,li,blockquote,section,article,main,h1,h2,h3,h4,h5,h6,pre,td,th,body'

export function scan(ignore?: Element, root = document.body, chat = false) {
  const blocks: Run[] = []
  let current: Run | undefined
  let parent: Element | null = null
  let units = 0
  let visited = 0
  function visit(node: Node, depth: number) {
    if (++visited > 16000 || depth > 100) throw Error('Scope too large')
    if (node === ignore) return
    if (node instanceof HTMLElement) {
      const style = getComputedStyle(node)
      if ((chat && node.matches('nav,aside,header,footer,[role="navigation"],[role="toolbar"],[role="button"]')) ||
          node.matches(excluded) || node.isContentEditable || style.userSelect === 'none' ||
          !node.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) ||
          style.clipPath !== 'none' || style.clip !== 'auto' || style.fontSize === '0px') {
        current = undefined
        return
      }
      for (const child of node.childNodes) visit(child, depth + 1)
    } else if (node instanceof Text && node.length) {
      const block = node.parentElement!.closest(paragraph)
      const range = new Range()
      range.selectNodeContents(node)
      const rect = range.getBoundingClientRect()
      if (!rect.width || !rect.height || rect.right < 0 || rect.bottom + scrollY < 0) {
        current = undefined
        return
      }
      // The traversal budget bounds the run count. Never truncate a scan:
      // later text can change which occurrence a saved quote identifies.
      if (units + node.length > maxTextUnits) throw Error('Scope too large')
      if (!current || block !== parent) {
        blocks.push(current = { text: '', offset: units, nodes: [] })
        parent = block
      }
      if (current.text.length + node.length > 4096) throw Error('Long paragraph')
      current.nodes.push(node)
      current.text += node.data
      units += node.length
    } else if (node instanceof Element) current = undefined
  }
  visit(root, 0)
  return blocks
}

export function selected(blocks: Run[], range?: Range): Span | null {
  if (!range) {
    const selection = getSelection()
    if (!selection || selection.rangeCount !== 1) return null
    range = selection.getRangeAt(0)
  }
  if (range.collapsed) return null
  for (const { nodes, text, offset } of blocks) {
    if (!nodes.includes(range.startContainer as Text) || !nodes.includes(range.endContainer as Text)) continue
    const index = (node: Node, n: number) => nodes.slice(0,nodes.indexOf(node as Text)).reduce((i,t) => i+t.length,n)
    const start = index(range.startContainer,range.startOffset)
    const end = index(range.endContainer,range.endOffset)
    const quote = text.slice(start,end)
    if (!quote.trim() || quote !== range.toString()) return null
    const graphemes = new Intl.Segmenter().segment(text)
    if (graphemes.containing(start)?.index !== start || (end < text.length && graphemes.containing(end)?.index !== end)) return null
    const wholeRun = Array.from(text.slice(0,start)).length <= 64 && Array.from(text.slice(end)).length <= 64
    return { start: offset + start, end: offset + end, quote, wholeRun,
      prefix: Array.from(text.slice(0,start)).slice(-64).join(''),
      suffix: Array.from(text.slice(end)).slice(0,64).join('') }
  }
  return null
}

export function rangeAt(blocks: Run[], start: number, end: number) {
  const block = blocks.find(b => start >= b.offset && end <= b.offset + b.text.length)
  if (!block || start >= end) return null
  const range = new Range()
  let cursor = block.offset
  for (const node of block.nodes) {
    if (start >= cursor && start < cursor + node.length) range.setStart(node,start-cursor)
    if (end <= cursor + node.length) {
      range.setEnd(node,end-cursor)
      return range
    }
    cursor += node.length
  }
  return null
}

// Refer only to other visible blocks in this explicitly requested snapshot.
export function snapshot(blocks: Run[]) {
  if (blocks.length > 256) throw Error('Snapshot too large')
  const cells = blocks.map(b => b.nodes[0]?.parentElement?.closest('td,th'))
  function label(cell?: Element) {
    if (!cell || cell.tagName !== 'TH') return
    const i = cells.indexOf(cell)
    if (i >= 0 && cells.lastIndexOf(cell) === i) return i
  }
  return blocks.map(({ text,nodes },i) => {
    const parent = nodes[0]?.parentElement
    const cell = cells[i]
    const kind = parent?.closest('h1,h2,h3,h4,h5,h6') ? 'heading'
      : parent?.closest('pre') ? 'code' : cell ? 'cell' : 'paragraph'
    const table = cell?.closest('table')
    if (cell instanceof HTMLTableCellElement && cell.tagName === 'TD' && table &&
        !table.querySelector('[rowspan],[colspan],[headers],table')) {
      const header = table.rows[0]?.cells[cell.cellIndex]
      const row = cell.closest('tr')?.cells[0]
      return { kind,text,columnLabel:header?.scope === 'row' ? undefined : label(header),
        rowLabel:row?.scope === 'col' ? undefined : label(row) }
    }
    return { kind,text }
  })
}
