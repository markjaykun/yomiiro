import { TextLayer } from 'pdfjs-dist'
import type { StructTreeNode, TextContent, TextItem, PDFPageProxy } from 'pdfjs-dist/types/src/display/api'
import { maxText } from './limits'
import { maxRuns, validLayout, type PdfLayout, type PdfRun } from './layout'
import { normalizePdfRadicals } from './text'

export function extract(content:TextContent) {
  let text = ''
  const items:TextItem[] = []
  const offsets:number[] = []
  const groups = new Map<string,number[]>()
  const stack:(string | undefined)[] = []
  const seen = new Set<string>()
  let tagged = true
  for (const item of content.items) {
    if (!('str' in item)) {
      if (item.type === 'endMarkedContent') {
        if (!stack.length) tagged = false
        stack.pop()
      } else if (stack.length < 80) {
        if (item.id && seen.has(item.id)) tagged = false
        if (item.id) seen.add(item.id)
        stack.push(item.id || stack.at(-1))
      } else tagged = false
      continue
    }
    if (item.str && items.length <= maxRuns) {
      const group = stack.at(-1)
      if (!group) tagged = false
      else {
        const runs = groups.get(group) ?? []
        if (!groups.has(group)) groups.set(group,runs)
        runs.push(items.length)
      }
      const str = normalizePdfRadicals(item.str)
      items.push(str === item.str ? item : {...item,str})
      offsets.push(text.length)
    }
    // Keep the original spelling available for proofs of older highlights.
    text += item.str + (item.hasEOL ? '\n' : '')
    if (text.length > maxText) throw Error()
  }
  return {text,items,offsets,groups:tagged && !stack.length ? groups : null}
}

function readingOrder(tree:StructTreeNode, groups:Map<string,number[]>, count:number) {
  const seen = new Set<string>()
  const order:number[] = []
  let visited = 0
  function visit(node:StructTreeNode | StructTreeNode['children'][number], depth:number): boolean {
    if (++visited > 4*maxRuns || depth > 80) return false
    if ('children' in node) return node.children.every(child => visit(child,depth+1))
    if (node.type !== 'content') return true
    if (seen.has(node.id)) return false
    seen.add(node.id)
    const group = groups.get(node.id)
    if (group) for (const index of group) order.push(index)
    return true
  }
  return tree && visit(tree,0) && order.length === count ? order : null
}

export async function measure(
  page:PDFPageProxy, viewport:ReturnType<PDFPageProxy['getViewport']>, content:TextContent,
  {text,items,offsets,groups}:ReturnType<typeof extract>,
): Promise<PdfLayout | null> {
  if (!text.trim() || items.length > maxRuns) return null
  const container = document.createElement('div')
  document.body.append(container)
  try {
    const styles:TextContent['styles'] = Object.create(null)
    for (const item of items) {
      const style = content.styles[item.fontName]
      const [a,b,c,d] = item.transform
      const axis = Math.hypot(a,b)*Math.hypot(c,d)
      if (!style || style.vertical || (item.dir !== 'ltr' && item.dir !== 'rtl') ||
          !Number.isFinite(axis) || !axis || Math.abs(a*c+b*d) > axis*0.001 || a*d-b*c <= 0) return null
      const fontFamily = style.fontFamily === 'serif' || style.fontFamily === 'monospace' ? style.fontFamily : 'sans-serif'
      styles[item.fontName] = {ascent:style.ascent,descent:style.descent,vertical:false,fontFamily}
    }
    const layer = new TextLayer({textContentSource:{items,styles,lang:null},container,viewport})
    await layer.render()
    const {width,height,rotation,userUnit} = viewport
    const [xMin,yMin,xMax,yMax] = viewport.viewBox
    if (xMin === undefined || xMax === undefined || yMin === undefined || yMax === undefined) return null
    const pageWidth = xMax-xMin, pageHeight = yMax-yMin
    const runs:PdfRun[] = []
    for (const [index,span] of layer.textDivs.entries()) {
      const style = span.style
      const localX = parseFloat(style.left) * pageWidth * userUnit / 100
      const localY = parseFloat(style.top) * pageHeight * userUnit / 100
      const [x,y] = rotation === 90 ? [width-localY,localX] :
        rotation === 180 ? [width-localX,height-localY] :
        rotation === 270 ? [localY,height-localX] : [localX,localY]
      const angle = (rotation+parseFloat(style.getPropertyValue('--rotate') || '0')+360)%360
      const snapped = Math.round(angle/90)*90
      if (Math.abs(angle-snapped) > 0.01) return null
      const start = offsets[index], item = items[index]
      if (start === undefined || !item) return null
      runs.push({start,end:start+item.str.length,x,y,angle:snapped%360,
        size:parseFloat(style.getPropertyValue('--font-height'))*userUnit,
        scale:Number(style.getPropertyValue('--scale-x') || '1'),
        dir:span.dir as PdfRun['dir'],font:style.fontFamily as PdfRun['font']})
    }
    const order = groups ? readingOrder(await page.getStructTree(),groups,runs.length) : null
    const layout = {version:1 as const,width,height,runs,order}
    return validLayout(layout,text,Math.ceil(width),Math.ceil(height)) ? layout : null
  } catch {
    return null
  } finally {
    container.remove()
  }
}
