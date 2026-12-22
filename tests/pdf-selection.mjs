import assert from 'node:assert/strict'

export async function selectPdf(page, first = 0, last = first) {
  await page.locator('#text > span').nth(last).scrollIntoViewIfNeeded()
  const [start,end] = await page.evaluate(([first,last]) => {
    const runs = document.querySelectorAll('#text > span')
    const glyph = (i, edge) => {
      const text = runs[i].firstChild
      const range = new Range()
      const index = edge ? text.length - 1 : 0
      range.setStart(text,index)
      range.setEnd(text,index+1)
      const rect = range.getBoundingClientRect()
      return [edge ? rect.right-.2 : rect.left+.2, (rect.top+rect.bottom)/2]
    }
    return [glyph(first,false), glyph(last,true)]
  },[first,last])
  await page.mouse.move(...start)
  await page.mouse.down()
  await page.mouse.move(...end,{steps:3})
  await page.mouse.up()
}

export async function selectPdfLine(page, line) {
  const runs = await page.locator('#text > span').allTextContents()
  for (let first = 0; first < runs.length; first++) {
    let text = ''
    for (let last = first; last < runs.length; last++) {
      text += runs[last]
      if (text === line) {
        await selectPdf(page,first,last)
        return text
      }
      if (!line.startsWith(text)) break
    }
  }
  assert.fail(`No PDF runs match: ${line}`)
}

export async function pdfButton(page, context, label, touch = false) {
  const cdp = await context.newCDPSession(page)
  try {
    const {root} = await cdp.send('DOM.getDocument',{depth:-1,pierce:true})
    const find = (node,match) => match(node) ? node :
      [...node.children ?? [],...node.shadowRoots ?? []].map(n => find(n,match)).find(Boolean)
    const target = find(root,node => node.localName === 'button' &&
      node.children?.some(child => child.nodeName === '#text' && child.nodeValue === label))
    assert.ok(target,label)
    const {model:{content:q}} = await cdp.send('DOM.getBoxModel',{nodeId:target.nodeId})
    const x = (q[0]+q[4])/2, y = (q[1]+q[5])/2
    if (touch) {
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    } else await page.mouse.click(x,y)
  } finally { await cdp.detach() }
}
