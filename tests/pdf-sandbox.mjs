import { exercise } from './safety-context.mjs'
import assert from 'node:assert/strict'

await exercise(async ({page,root,context}) => {
  const print = await context.newPage()
  await print.setContent('<p>Example</p><p style="break-before:page">読み色</p>')
  const file = [...await print.pdf()]
  await page.goto(root+'access.html')
  const parse = (bytes,number) => page.evaluate(([data,number]) => new Promise(resolve => {
    const f = document.createElement('iframe')
    f.src = 'pdf-sandbox.html'
    f.onload = () => {
      const {port1,port2} = new MessageChannel()
      port1.onmessage = ({data}) => {
        resolve(data && [data.text,data.pages,data.bitmap instanceof ImageBitmap])
        f.remove()
        port1.close()
      }
      f.contentWindow.postMessage({bytes:new Uint8Array(data),number},'*',[port2])
    }
    document.body.append(f)
  }),[bytes,number])
  assert.deepEqual(await parse(file,1),['Example',2,true])
  assert.match((await parse(file,2))[0],/読み[色⾊]/)
  assert.equal(await parse([1,2],1),false)
  assert.equal(await parse(file,101),false)
  console.log('PASS isolated PDF bitmap, selectable English and Japanese, malformed and page bounds')
})
