import { exercise } from './safety-context.mjs'
import { mkdtemp,writeFile,rename,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const dir = await mkdtemp(join(tmpdir(),'private-path-'))
const file = join(dir,'secret.html')
const moved = join(dir,'renamed.htm')
const copy = join(dir,'copy.html')
const body = '<p>Example <b>code</b></p>'
try {
  await writeFile(file,body)
  await writeFile(copy,body + '<script>document.title = "copy"</script>')
  await exercise(async ({page,context,root}) => {
    await page.goto(root+'panel.html')
    const site = await context.newPage()
    const unmarked = async () => {
      await page.waitForSelector('.swatch')
      await page.waitForFunction(() => !document.querySelector('article'))
      assert.equal(await site.evaluate(() => CSS.highlights.size),0)
    }
    await site.goto(pathToFileURL(file).href)
    await page.waitForSelector('.swatch')
    await site.evaluate(() => {
      const node = document.querySelector('b').firstChild
      getSelection().setBaseAndExtent(node,0,node,4)
    })
    await page.locator('.swatch').first().click()
    await page.waitForSelector('article')
    await site.waitForFunction(() => CSS.highlights.size === 1)
    await site.goto(pathToFileURL(copy).href)
    await unmarked()
    await site.goto('about:blank')
    await rename(file,moved)
    await site.goto(pathToFileURL(moved).href)
    await unmarked()
    assert.doesNotMatch(await page.content(),/secret.html|private-path-|renamed.htm|Save title|タイトルとリンク/)
    await site.goto('about:blank')
    await rename(moved,file)
    await site.goto(pathToFileURL(file).href)
    await site.waitForFunction(() => CSS.highlights.size === 1)
    await page.waitForSelector('article')
    await writeFile(file,'<p>Changed <b>code</b></p>')
    await site.reload()
    await unmarked()
    console.log('PASS local HTML copies, renames, changed text and path omission')
  },['file:///*'])
} finally { await rm(dir,{recursive:true,force:true}) }
