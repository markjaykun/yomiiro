import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'
import { localized } from './ui-matrix.mjs'
import { selectPdf } from './pdf-selection.mjs'

function fixture(stream, extra = '', toUnicode = '') {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 400] ' + extra +
      ' /Resources << /Font << /F 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica' + (toUnicode ? ' /ToUnicode 6 0 R' : '') + ' >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
  ]
  if (toUnicode) objects.push('<< /Length ' + toUnicode.length + ' >>\nstream\n' + toUnicode + '\nendstream')
  let pdf = '%PDF-1.4\n'
  const offsets = objects.map((object,i) => {
    const offset = pdf.length
    pdf += `${i+1} 0 obj\n${object}\nendobj\n`
    return offset
  })
  const xref = pdf.length
  pdf += 'xref\n0 ' + (objects.length+1) + '\n0000000000 65535 f \n' +
    offsets.map(offset => String(offset).padStart(10,'0')+' 00000 n \n').join('') +
    'trailer\n<< /Size ' + (objects.length+1) + ' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n'
  return Buffer.from(pdf)
}

await exercise(async ({page,root,context}) => {
  const print = await context.newPage()
  await print.setContent('<p>Example</p><p style="break-before:page">読み色</p>')
  const file = [...await print.pdf({tagged:true})]
  await print.setContent('<main style="columns:2"><p>Column one</p><p style="break-before:column">Column two</p></main>')
  const columns = [...await print.pdf({tagged:true})]
  await print.setContent('<p lang="ja" style="writing-mode:vertical-rl">日本語テキスト</p>')
  const vertical = [...await print.pdf({tagged:true})]
  await print.close()
  await page.goto(root+'access.html')
  const parse = (bytes,number,target) => page.evaluate(([data,number,target]) => new Promise(resolve => {
    const f = document.createElement('iframe')
    f.src = 'pdf-sandbox.html'
    f.onload = () => {
      const {port1,port2} = new MessageChannel()
      port1.onmessage = ({data}) => {
        resolve(data && {text:data.text,pages:data.pages,layout:data.layout,
          width:data.bitmap?.width,height:data.bitmap?.height,
          bitmap:data.bitmap instanceof ImageBitmap,version:data.version,page:data.page})
        data?.bitmap?.close()
        f.remove()
        port1.close()
      }
      f.contentWindow.postMessage({bytes:new Uint8Array(data),number,target},'*',[port2])
    }
    document.body.append(f)
  }),[bytes,number,target])
  const english = await parse(file,1)
  assert.deepEqual([english.text,english.pages,english.bitmap,english.version,english.page],['Example',2,true,1,1])
  assert.deepEqual(english.layout.order,[0])
  const dense = await parse(file,1,english.width*2)
  assert.equal(dense.width,english.width*2)
  assert.equal(dense.height,english.height*2)
  assert.deepEqual(dense.layout,english.layout)
  assert.equal(await parse(file,1,-1),false)
  const ja = await parse(file,2)
  assert.match(ja.text,/読み[色⾊]/)
  assert.ok(ja.layout?.runs.length)
  const multi = await parse(columns,1)
  assert.match(multi.text,/Column one\s*Column two/)
  assert.ok(multi.layout.runs.at(-1).x > multi.layout.runs[0].x)
  const jaVertical = await parse(vertical,1)
  assert.match(jaVertical.text.normalize('NFKC').replaceAll(/\s/g,''),/日本語テキスト/)
  if (jaVertical.layout) assert.ok(jaVertical.layout.runs.at(-1).y > jaVertical.layout.runs[0].y)

  const rotatedFile = fixture('BT /F 16 Tf 30 340 Td (Rotated) Tj ET',
    '/Rotate 90 /CropBox [10 20 220 370]')
  const rotated = await parse([...rotatedFile],1)
  assert.deepEqual([rotated.layout.width,rotated.layout.height,rotated.layout.runs[0].angle],[350,210,90])
  const many = await parse([...fixture('BT /F 12 Tf\n' +
    Array.from({length:8193},(_,i) => `1 0 0 1 20 ${i % 2 ? 100 : 120} Tm /Span BMC (x) Tj EMC\n`).join('') +
    'ET')],1)
  assert.ok(many.text.length >= 8193)
  assert.equal(many.layout,null)
  assert.equal(await parse([1,2],1),false)
  assert.equal(await parse(file,1001),false)
  await page.goto(root+'pdf.html')
  const load = async buffer => {
    await page.locator('#file').setInputFiles({name:'synthetic.pdf',mimeType:'application/pdf',buffer:Buffer.from(buffer)})
    await page.waitForFunction(() => document.activeElement?.id === 'page-heading')
  }
  const capture = async (selector, expected) => {
    if (expected.length === 1) await selectPdf(page)
    else {
      await page.locator(selector).evaluate(run => {
        run.closest('section').focus()
        const node = run.firstChild
        getSelection().setBaseAndExtent(node,0,node,node.length-1)
      })
      await page.keyboard.press('Shift+ArrowRight')
    }
    assert.equal(await page.evaluate(() => getSelection().toString().normalize('NFKC')),expected)
    await page.keyboard.press('1')
  }
  const overlay = page.locator('#text > span')
  const ranges = page.locator('#highlight-paint > div')
  const matchesInk = () => page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    const bounds = canvas.getBoundingClientRect()
    const mark = document.querySelector('#highlight-paint > div').getBoundingClientRect()
    const factor = canvas.width/bounds.width
    const x = Math.round((mark.left-bounds.left)*factor)
    const y = Math.round((mark.top-bounds.top)*factor)
    const rgba = canvas.getContext('2d').getImageData(x,y,
      Math.ceil(mark.width*factor),Math.ceil(mark.height*factor)).data
    return rgba.some((byte,index) => index % 4 === 0 && byte < 100)
  })
  for (const [buffer,expected] of [[columns,'Column one'],[rotatedFile,'Rotated']]) {
    await load(buffer)
    const strings = await overlay.allTextContents()
    assert.equal(strings[0],expected)
    if (buffer === columns) assert.deepEqual(strings.filter(text => text.trim()),['Column one','Column two'])
    await capture('#text > span:first-child',expected)
    await ranges.first().waitFor()
    assert.equal(await matchesInk(),true)
  }
  await load(file)
  await page.locator('#next-page').click()
  await page.waitForFunction(() => document.activeElement?.id === 'page-heading' && document.querySelector('#page-number').value === '2')
  const jaRun = (await overlay.first().textContent()).normalize('NFKC')
  await capture('#text > span:first-child',jaRun)
  await ranges.first().waitFor()
  assert.equal(await matchesInk(),true)
  await load(vertical)
  if (jaVertical.layout) {
    const first = (await overlay.first().textContent()).normalize('NFKC')
    await capture('#text > span:first-child',first)
    await ranges.first().waitFor()
    assert.equal(await matchesInk(),true)
  }
  await load(fixture('BT /F 16 Tf 1 0.2 0 1 36 330 Tm (Fallback text) Tj ET'))
  assert.equal(await overlay.count(),0)
  await page.getByText(localized('Text couldn’t be aligned to this page.','テキストをページに重ねられませんでした。')).waitFor()
  await page.locator('#text-fallback > summary').press('Enter')
  await capture('#extracted-text > div:first-child','Fallback text')
  await page.locator('article').waitFor()
  assert.equal(await ranges.count(),0)

  const repeatedRadicals = fixture('BT /F 8 Tf 36 374 Td 10 TL (AC) Tj\n' +
    "T* (A) Tj\n".repeat(32) + 'T* (B) Tj ET','',
    'begincmap\n1 begincodespacerange\n<00> <ff>\nendcodespacerange\n' +
    '3 beginbfchar\n<41> <2F24>\n<42> <5927>\n<43> <0078>\nendbfchar\nendcmap')
  const raw = await parse([...repeatedRadicals],1)
  assert.deepEqual(raw.text.trim().split('\n'),['⼤x',...Array(32).fill('⼤'),'大'])
  await load(repeatedRadicals)
  await capture('#text > span:first-child','大x')
  const card = page.locator('article')
  await card.locator('blockquote').filter({hasText:'大x'}).waitFor()
  await ranges.first().waitFor()
  const [left,right,y] = await overlay.first().evaluate(run => {
    const node = run.firstChild
    const range = new Range()
    range.setStart(node,1)
    range.setEnd(node,2)
    const rect = range.getBoundingClientRect()
    return [rect.left+.2,rect.right-.2,(rect.top+rect.bottom)/2]
  })
  await page.mouse.move(left,y)
  await page.mouse.down()
  await page.mouse.move(right,y,{steps:3})
  await page.mouse.up()
  assert.equal(await page.evaluate(() => getSelection().toString()),'x')
  await page.keyboard.press('2')
  const trimmed = card.filter({has:page.getByText('大',{exact:true})})
  await trimmed.waitFor()
  const outcome = await trimmed.evaluate(node => ({
    recoverable:!!node.querySelector('.missing'),
    paintTops:[...document.querySelectorAll('#highlight-paint > div')].map(mark => mark.getBoundingClientRect().top),
    otherY:document.querySelector('#text > span:last-child').getBoundingClientRect().top,
  }))
  assert.equal(outcome.recoverable,true,JSON.stringify(outcome))
  assert.equal(outcome.paintTops.length,1)
  console.log('PASS an over-limit normalized PDF quote remains recoverable after trimming')
  console.log('PASS isolated PDF bitmap, selectable English and Japanese, malformed and page bounds')
  console.log('PASS tagged reading order, aligned multicolumn, rotated crop and Japanese paint, and explicit text fallback')
})
