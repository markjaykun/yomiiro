import { rangeAt, selected } from '../reading/surface'
import type { Block } from '../reading/anchors'
import type { Paint } from '../reading/protocol'
import type { PdfLayout } from './layout'
import { normalizePdfRadicals } from './text'

type Line = {text:string, offset:number, nodes:Text[]}

export function textLayer(
  source:string, layout:PdfLayout | null, overlay:HTMLElement, fallback:HTMLElement, paint:HTMLElement,
  stage:HTMLElement, bitmapWidth:number, signal:AbortSignal,
) {
  const blocks:Line[] = []
  const text = normalizePdfRadicals(source)
  const original = text === source ? undefined : source.split('\n')
  const legacyBlocks:Block[] | undefined = original && []
  const entries = new Map<number,Line>()
  const geometry = new Map<Text,{angle:number,order:number}>()
  let canonical = 0
  let legacy = 0
  for (const [index,line] of text.split('\n').entries()) {
    if (line) {
      const block = {text:line,offset:legacy,nodes:[]}
      blocks.push(block)
      if (original && legacyBlocks) legacyBlocks.push({text:original[index]!,offset:legacy})
      entries.set(canonical,block)
      legacy += line.length
    }
    canonical += line.length+1
  }

  if (layout) {
    let cursor = 0
    let line:Line | undefined
    const runs = layout.runs.map(run => {
      if (!line || run.start !== cursor) line = entries.get(run.start)
      const span = document.createElement('span')
      const node = document.createTextNode(text.slice(run.start,run.end))
      span.append(node)
      line?.nodes.push(node)
      cursor = run.end
      span.dir = run.dir
      span.style.fontFamily = run.font
      const unit = (n:number) => n/bitmapWidth*100+'cqw'
      span.style.left = unit(run.x)
      span.style.top = unit(run.y)
      span.style.fontSize = unit(run.size)
      span.style.transform = `rotate(${run.angle}deg) scaleX(${run.scale})`
      return span
    })
    const order = layout.order ?? runs.map((_,i) => i)
    overlay.replaceChildren(...order.map((index,position) => {
      const run = runs[index]!
      geometry.set(run.firstChild as Text,{angle:layout.runs[index]!.angle,order:position})
      return run
    }))
  } else {
    fallback.replaceChildren(...blocks.map(block => {
      const line = document.createElement('div')
      const node = document.createTextNode(block.text)
      block.nodes.push(node)
      line.append(node)
      return line
    }))
  }

  function targetAt(start:number, end:number) {
    const target = rangeAt(blocks,start,end)
    const line = blocks.find(b => start >= b.offset && end <= b.offset+b.text.length)
    if (!target || !line || target.toString() !== line.text.slice(start-line.offset,end-line.offset)) return null
    const rects:DOMRect[] = []
    if (layout) {
      const first = line.nodes.indexOf(target.startContainer as Text)
      const last = line.nodes.indexOf(target.endContainer as Text)
      if (first < 0 || last < first) return null
      const startGeometry = geometry.get(line.nodes[first]!)!
      let crossStart = -Infinity, crossEnd = Infinity
      for (let i = first; i <= last; i++) {
        const node = line.nodes[i]!
        const position = geometry.get(node)!
        if (position.order !== startGeometry.order+i-first || position.angle !== startGeometry.angle) return null
        const fragment = new Range()
        fragment.setStart(node,i === first ? target.startOffset : 0)
        fragment.setEnd(node,i === last ? target.endOffset : node.length)
        const rect = fragment.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return null
        const rotated = position.angle % 180 !== 0
        crossStart = Math.max(crossStart,rotated ? rect.left : rect.top)
        crossEnd = Math.min(crossEnd,rotated ? rect.right : rect.bottom)
        if (crossStart >= crossEnd) return null
        rects.push(rect)
      }
      const area = stage.getBoundingClientRect()
      if (!rects.some(rect => rect.right > area.left && rect.left < area.right &&
        rect.bottom > area.top && rect.top < area.bottom)) return null
    }
    return {target,rects}
  }
  function select(target?:Range) {
    const span = selected(blocks,target)
    if (!span || span.quote.length > 4096) return null
    if (!layout && fallback.closest('details')?.open === false) return null
    if (!targetAt(span.start,span.end)) return null
    return span
  }

  // A short tap selects a word. Keep native long-press selection and scrolling.
  for (const surface of [overlay,fallback]) {
    surface.addEventListener('click',event => {
      if (!event.isTrusted || !(event instanceof PointerEvent) ||
          !['touch','pen'].includes(event.pointerType) || !getSelection()?.isCollapsed) return
      const point = document.caretPositionFromPoint?.(event.clientX,event.clientY)
      const node = point?.offsetNode
      if (!point || !(node instanceof Text) || !surface.contains(node)) return
      const words = new Intl.Segmenter(document.documentElement.lang,{granularity:'word'}).segment(node.data)
      const word = words.containing(point.offset) ?? words.containing(point.offset-1)
      if (!word?.isWordLike) return
      const range = new Range()
      range.setStart(node,word.index)
      range.setEnd(node,word.index+word.segment.length)
      const box = range.getBoundingClientRect()
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom || !select(range)) return
      getSelection()?.removeAllRanges()
      getSelection()?.addRange(range)
    },{signal})
  }

  let marks:Paint[] = []
  const sheet = new CSSStyleSheet()
  if (!layout) document.adoptedStyleSheets = [...document.adoptedStyleSheets,sheet]
  function repaint() {
    if (signal.aborted) return
    const area = stage.getBoundingClientRect()
    const boxes = document.createDocumentFragment()
    const rules:string[] = []
    for (const {start,end,color} of marks) {
      const match = targetAt(start,end)
      if (!match || !/^#[a-f0-9]{6}$/i.test(color)) continue
      if (!layout) {
        const id = 'pdf'+rules.length
        CSS.highlights.set(id,new Highlight(match.target))
        rules.push('::highlight('+id+'){background-color:'+color+';color:black;text-decoration:underline}')
        continue
      }
      for (const rect of match.rects) {
        const left = Math.max(rect.left,area.left), top = Math.max(rect.top,area.top)
        const width = Math.min(rect.right,area.right)-left, height = Math.min(rect.bottom,area.bottom)-top
        if (width <= 0 || height <= 0) continue
        const box = document.createElement('div')
        box.style.left = left-area.left+'px'
        box.style.top = top-area.top+'px'
        box.style.width = width+'px'
        box.style.height = height+'px'
        box.style.backgroundColor = color
        boxes.append(box)
      }
    }
    if (layout) paint.replaceChildren(boxes)
    else sheet.replaceSync(rules.join(''))
  }
  const observer = layout ? new ResizeObserver(repaint) : undefined
  observer?.observe(stage)
  signal.addEventListener('abort',() => {
    observer?.disconnect()
    marks = []
    paint.replaceChildren()
    if (!layout) {
      CSS.highlights.clear()
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== sheet)
    }
  },{once:true})
  return {
    blocks, legacyBlocks, select,
    range:targetAt,
    hasSelection() {
      const selection = getSelection()
      if (!selection || selection.isCollapsed || !selection.rangeCount) return false
      const target = selection.getRangeAt(0)
      const root = layout ? overlay : fallback
      return !root.closest('[hidden]') && target.intersectsNode(root)
    },
    render(next:Paint[]) {
      marks = next
      if (!layout) CSS.highlights.clear()
      repaint()
    },
    jump(start:number,end:number) {
      const match = targetAt(start,end)
      if (!match) return false
      const rect = match.rects[0]
      if (rect) {
        const pan = stage.parentElement!
        const area = pan.getBoundingClientRect()
        pan.scrollBy({left:(rect.left + rect.right)/2 - area.left - pan.clientWidth/2})
        window.scrollBy({top:(rect.top + rect.bottom)/2 - innerHeight/2})
        return true
      }
      const details = fallback.closest('details')
      if (!layout && details) details.open = true
      match.target.startContainer.parentElement?.scrollIntoView({block:'center',inline:'center'})
      return true
    },
  }
}
