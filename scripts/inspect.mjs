import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

export const sha256 = data => createHash('sha256').update(data).digest('hex')
const expected = [
  'LICENSE.txt','PDFJS-LICENSE.txt','ZOD-LICENSE.txt','THIRD-PARTY.txt','manifest.json',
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
    'bc11ac6f1ae96ecb42a06a7de7a6c537f94c6adadcdfde0e827f26682a8a1173','Review manifest changes')
}

export function inspect(dir) {
  const entries = readdirSync(dir,{withFileTypes:true})
  assert.deepEqual(entries.map(e => e.name).sort(),expected,'Unexpected package contents')
  assert.ok(entries.every(e => e.isFile()),'Regular files only')
  const files = new Map(expected.map(name => [name,readFileSync(join(dir,name))]))
  verifyManifest(files.get('manifest.json'),JSON.parse(readFileSync('package.json')).version)
  assert.deepEqual(files.get('LICENSE.txt'),readFileSync('LICENSE'))
  // Recheck upstream worker components before changing this pin.
  assert.equal(sha256(files.get('THIRD-PARTY.txt')),
    '0d145a6cbd29ceb243eb46809f79945d183d29509fe3869dc043285f144fa6c3','Review third-party notices')
  const notices = files.get('THIRD-PARTY.txt').toString()
  for (const [pkg,label,license] of [['pdfjs-dist','PDFJS','Apache-2.0'],['zod','ZOD','MIT']]) {
    const root = join('node_modules',pkg)
    const meta = JSON.parse(readFileSync(join(root,'package.json')))
    assert.equal(meta.license,license)
    assert.ok(notices.toLowerCase().includes(pkg+' '+meta.version),'Update dependency notices')
    assert.deepEqual(files.get(label+'-LICENSE.txt'),readFileSync(join(root,'LICENSE')))
  }
  for (const [name,data] of files) {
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
