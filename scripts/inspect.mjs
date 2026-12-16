import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

export const sha256 = data => createHash('sha256').update(data).digest('hex')
const expected = [
  'LICENSE.txt','PDFJS-LICENSE.txt','ZOD-LICENSE.txt','THIRD-PARTY.txt','manifest.json',
  'icon16.png','icon32.png','icon48.png','icon128.png',
  '_locales/en/messages.json','_locales/ja/messages.json',
  'access.html','library.html','panel.html','pdf.html','pdf-sandbox.html','recovery.html',
  'local.css','library.css','panel.css','pdf.css',
  'access.js','broker.js','client.js','library.js','panel.js','pdf.js','pdf-sandbox.js',
  'recovery.js','recovery-worker.js',
].sort()

// Only the version may vary. Keep the reviewed byte digest for every other field,
// including permissions, sandbox, CSP, whitespace and duplicate JSON keys.
export function verifyManifest(bytes,version) {
  assert.match(version,/^(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})$/)
  assert.ok(version !== '0.0.0' && version.split('.').every(n => Number(n) <= 65535))
  assert.equal(JSON.parse(bytes).version,version,'Extension and package versions must match')
  const source = bytes.toString()
  const pinned = source.replace('"version": "' + version + '"','"version": "0.1.0"')
  assert.equal(sha256(pinned),
    'f9dd589c1d3b73b59d53fdccdbfd9d37e40b1865379ba824f7248b9cad372c31','Review manifest changes')
}

export function inspect(dir) {
  const entries = readdirSync(dir,{withFileTypes:true,recursive:true})
  const name = e => relative(dir,join(e.parentPath,e.name)).split(sep).join('/')
  assert.deepEqual(entries.filter(e => e.isDirectory()).map(name).sort(),
    ['_locales','_locales/en','_locales/ja'],'Unexpected package directories')
  assert.deepEqual(entries.filter(e => !e.isDirectory()).map(name).sort(),expected,'Unexpected package contents')
  assert.ok(entries.every(e => e.isDirectory() || e.isFile()),'Regular files only')
  const files = new Map(expected.map(name => [name,readFileSync(join(dir,name))]))
  verifyManifest(files.get('manifest.json'),JSON.parse(readFileSync('package.json')).version)
  assert.deepEqual(files.get('LICENSE.txt'),readFileSync('LICENSE'))
  // Recheck upstream worker components before changing this pin.
  assert.equal(sha256(files.get('THIRD-PARTY.txt')),
    '9e55346d42b4e7a01173a5189a44b3ac6f4b28561a5531d428024897096ab338','Review third-party notices')
  const notices = files.get('THIRD-PARTY.txt').toString()
  for (const [pkg,label,license] of [['pdfjs-dist','PDFJS','Apache-2.0'],['zod','ZOD','MIT']]) {
    const root = join('node_modules',pkg)
    const meta = JSON.parse(readFileSync(join(root,'package.json')))
    assert.equal(meta.license,license)
    assert.ok(notices.toLowerCase().includes(pkg+' '+meta.version),'Update dependency notices')
    assert.deepEqual(files.get(label+'-LICENSE.txt'),readFileSync(join(root,'LICENSE')))
  }
  for (const [name,data] of files) {
    if (name.endsWith('.png') || name.startsWith('_locales/'))
      assert.deepEqual(data,readFileSync(join('safety',name)))
    if (/\.(html|css)$/.test(name)) {
      assert.deepEqual(data,readFileSync(join('safety',name)))
      const source = data.toString()
      assert.doesNotMatch(source,/@import|url\s*\(|\son\w+\s*=|<base\b/i)
      for (const [,target] of source.matchAll(/\b(?:src|href)="([^"]*)"/gi))
        assert.ok(files.has(target),'Unknown asset in '+name)
    }
  }
  return files
}
