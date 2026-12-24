import { pdfDimension } from './layout'
import { maxPixels } from './limits'

// Keep selection geometry in the original page units. Only the bitmap scales.
export function rasterSize(width:number, height:number, target:number) {
  if (![width,height].every(n => Number.isInteger(n) && n > 0 && n <= pdfDimension) ||
      width*height > maxPixels || !Number.isFinite(target) || target < 0) throw Error()
  const rows = (pixels:number) => Math.ceil(pixels*height/width)
  let low = width
  let high = Math.min(pdfDimension,Math.max(width,Math.ceil(target)))
  // Account for whole rows even at the pixel and dimension boundaries.
  while (low < high) {
    const mid = Math.ceil((low+high)/2)
    if (rows(mid) <= pdfDimension && mid*rows(mid) <= maxPixels) low = mid
    else high = mid-1
  }
  return {width:low,height:rows(low)}
}
