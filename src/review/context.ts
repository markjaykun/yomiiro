import type { Of } from '../reading/edit'

export type Scope = 'quote' | 'paragraph' | 'section' | 'custom' | 'full'
type Part = Of<'segment'>
type Snapshot = Of<'snapshot'>

function locate(part:Part, snapshot:Snapshot) {
  let match: { block:number, start:number, end:number } | undefined
  for (const [block,{text}] of snapshot.blocks.entries()) {
    const start = text.indexOf(part.quote)
    if (start < 0) continue
    if (match || text.indexOf(part.quote,start+1) !== -1) return
    const end = start+part.quote.length
    if (!text.slice(0,start).endsWith(part.prefix) || !text.slice(end).startsWith(part.suffix)) return
    match = { block,start,end }
  }
  return match
}

function surround(before:string, after:string, radius:number) {
  const left = Array.from(before)
  return { before:left.slice(Math.max(0,left.length-radius)).join(''), after:Array.from(after).slice(0,radius).join('') }
}

// An unmatched saved snapshot cannot supply context for a changed passage.
type Evidence = { before?:string, after?:string, partial?:boolean,
  range?:{ block:number, start:number, end:number } }
export function context(part:Part, scope:Scope, radius:number, snapshot?:Snapshot):Evidence|null {
  if (scope === 'quote') return {}
  if (scope === 'paragraph' && snapshot) {
    const match = locate(part,snapshot)
    const cell = match && snapshot.blocks[match.block]
    if (match && cell?.kind === 'cell') {
      const labels = [cell.columnLabel,cell.rowLabel].flatMap(i => {
        const block = i !== undefined && i < match.block ? snapshot.blocks[i] : undefined
        return block?.kind === 'cell' ? [block.text] : []
      })
      if (labels.length) return { before:[...labels,cell.text.slice(0,match.start)].join('\n'),
        after:cell.text.slice(match.end),partial:!snapshot.complete }
    }
  }
  if (scope === 'paragraph' && part.wholeRun)
    return { before:part.prefix,after:part.suffix }
  if (scope === 'custom' && (part.wholeRun ||
    (Array.from(part.prefix).length >= radius && Array.from(part.suffix).length >= radius)))
    return surround(part.prefix,part.suffix,radius)
  const found = snapshot && locate(part,snapshot)
  if (!snapshot || !found) return null
  if (scope === 'full') return { range:found }
  const { block,start,end } = found
  const text = snapshot.blocks[block]!.text
  let before = text.slice(0,start)
  let after = text.slice(end)
  if (scope === 'custom') return { ...surround(before,after,radius),partial:!snapshot.complete }
  if (scope === 'section') {
    let first = block
    while (first > 0 && snapshot.blocks[first]!.kind !== 'heading') first--
    let last = block+1
    while (last < snapshot.blocks.length && snapshot.blocks[last]!.kind !== 'heading') last++
    before = [...snapshot.blocks.slice(first,block).map(b => b.text),before].join('\n')
    after = [after,...snapshot.blocks.slice(block+1,last).map(b => b.text)].join('\n')
  }
  return { before,after,partial:!snapshot.complete }
}
