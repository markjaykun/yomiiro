// Optional local benchmark. Measure packaged search through the first page of
// rendered results, with a fresh synthetic database and no persistent index.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { exercise } from './safety-context.mjs'
import { sample, key, fixture, password } from './portable.mjs'

const [doc,tag,mark,segment] = sample()
const rows = [tag]
for (let i=0;i<100;i++) {
  const id = key(100+i)
  rows.push({ ...doc,id,title:'Study '+i,identity:i.toString(16).padStart(64,'0') })
  for (let j=0;j<100;j++) {
    const n = i*100+j
    const highlight = key(1000+n)
    const quote = (j%2 ? 'Reading' : '学習')+' example '+n
    rows.push({ ...mark,id:highlight,document:id,updated:n+1 },
      { ...segment,id:key(20000+n),highlight,quote,end:quote.length })
  }
}
const buffer = fixture(randomBytes(28).toString('hex'),rows)
assert.ok(buffer.length <= 8*1024*1024)
await exercise(async ({page,context,root}) => {
  context.setDefaultTimeout(45000)
  await page.goto(root+'recovery.html')
  await context.setOffline(true)
  await page.setInputFiles('#file',{name:'scale.yomiiro',mimeType:'application/octet-stream',buffer})
  await page.fill('#unlock',password)
  await page.click('#inspect')
  await page.click('#apply')
  await page.waitForFunction(()=>document.querySelector('#records').options.length===10101)
  const start = performance.now()
  await page.goto(root+'library.html')
  await page.click('#nav-marks')
  await page.waitForSelector('article.mark')
  const elapsed = performance.now()-start
  const stats = await page.evaluate(() => {
    const input = document.querySelector('[type=search]')
    const samples = []
    const counts = []
    for (let i=0;i<21;i++) {
      for (const term of ['example','学習','READING','absent']) {
        const start = performance.now()
        input.value = term
        input.dispatchEvent(new Event('input',{bubbles:true}))
        const count = parseInt(document.querySelector('#notice').textContent)
        const rendered = document.querySelectorAll('article.mark').length
        if (rendered !== Math.min(count,50)) throw Error('Unexpected page size')
        document.body.getBoundingClientRect()
        if (i) samples.push(performance.now()-start)
        else counts.push(count)
      }
    }
    return {counts,p95:samples.sort((a,b)=>a-b)[Math.ceil(samples.length*0.95)-1]}
  })
  assert.deepEqual(stats.counts,[10000,5000,5000,0])
  console.log('PASS synthetic search',context.browser().version(),buffer.length,'encrypted bytes',
    Math.round(elapsed),'ms to marks',stats.p95.toFixed(2),'ms warm p95')
},false,true)
