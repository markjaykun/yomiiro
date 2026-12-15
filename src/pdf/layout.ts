export const maxRuns = 8192
export const pdfDimension = 4096
export const maxRunScale = 32

export type PdfRun = {
  start:number, end:number, x:number, y:number, size:number, scale:number,
  angle:number, dir:'ltr' | 'rtl', font:'sans-serif' | 'serif' | 'monospace'
}
export type PdfLayout = {version:1, width:number, height:number, runs:PdfRun[], order:number[] | null}

function object(value:unknown): value is Record<string,unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
const between = (value:unknown, min:number, max:number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max

export function validLayout(value:unknown, text:string, width:number, height:number): value is PdfLayout {
  if (!object(value) || Object.keys(value).length !== 5 || value.version !== 1 ||
      !between(value.width,Number.MIN_VALUE,pdfDimension) || !between(value.height,Number.MIN_VALUE,pdfDimension) ||
      Math.ceil(value.width) !== width || Math.ceil(value.height) !== height ||
      !Array.isArray(value.runs) || !value.runs.length || value.runs.length > maxRuns) return false
  let cursor = 0
  for (const run of value.runs) {
    if (!object(run) || Object.keys(run).length !== 9 ||
        !between(run.start,cursor,text.length) || !Number.isInteger(run.start) ||
        !between(run.end,run.start+1,text.length) || !Number.isInteger(run.end) ||
        /[^\n]/.test(text.slice(cursor,run.start)) || text.slice(run.start,run.end).includes('\n') ||
        !between(run.x,-width,2*width) || !between(run.y,-height,2*height) ||
        !between(run.size,0.01,pdfDimension) || !between(run.scale,1/maxRunScale,maxRunScale) ||
        (run.angle !== 0 && run.angle !== 90 && run.angle !== 180 && run.angle !== 270) ||
        (run.dir !== 'ltr' && run.dir !== 'rtl') ||
        (run.font !== 'sans-serif' && run.font !== 'serif' && run.font !== 'monospace')) return false
    cursor = run.end
  }
  if (/[^\n]/.test(text.slice(cursor))) return false
  const count = value.runs.length
  return value.order === null || (Array.isArray(value.order) && value.order.length === count &&
    new Set(value.order).size === value.order.length &&
    Array.from(value.order).every(i => Number.isInteger(i) && i >= 0 && i < count))
}
