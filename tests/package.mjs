import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inspect } from '../scripts/inspect.mjs'

const dir = mkdtempSync(join(tmpdir(),'yomiiro-package-'))
try {
  cpSync('build/safety',dir,{recursive:true})
  const files = inspect(dir)
  const manifest = JSON.parse(files.get('manifest.json'))
  assert.equal(manifest.default_locale,'en')
  assert.equal(manifest.description,'__MSG_extensionDescription__')
  for (const locale of ['en','ja']) {
    const summary = JSON.parse(files.get(`_locales/${locale}/messages.json`)).extensionDescription.message
    assert.ok(summary.length > 0 && summary.length <= 132)
  }
  assert.equal(manifest.key,undefined)
  assert.deepEqual(Object.keys(manifest.icons),['16','32','48','128'])
  for (const [size,name] of Object.entries(manifest.icons)) {
    const png = files.get(name)
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
    assert.equal(png.readUInt32BE(16),Number(size))
    assert.equal(png.readUInt32BE(20),Number(size))
  }
  manifest.permissions.push('history')
  writeFileSync(join(dir,'manifest.json'),JSON.stringify(manifest))
  assert.throws(() => inspect(dir),/manifest changes/)
  writeFileSync(join(dir,'manifest.json'),files.get('manifest.json'))
  writeFileSync(join(dir,'ZOD-LICENSE.txt'),'')
  assert.throws(() => inspect(dir),assert.AssertionError)
  writeFileSync(join(dir,'ZOD-LICENSE.txt'),files.get('ZOD-LICENSE.txt'))
  writeFileSync(join(dir,'THIRD-PARTY.txt'),files.get('THIRD-PARTY.txt').subarray(0,-1))
  assert.throws(() => inspect(dir),/third-party notices/)
  writeFileSync(join(dir,'THIRD-PARTY.txt'),files.get('THIRD-PARTY.txt'))
  writeFileSync(join(dir,'_locales/en/extra.txt'),'synthetic')
  assert.throws(() => inspect(dir),/Unexpected package contents/)
  rmSync(join(dir,'_locales/en/extra.txt'))
  writeFileSync(join(dir,'private.txt'),'synthetic')
  assert.throws(() => inspect(dir),/Unexpected package contents/)
  console.log('PASS package inventory, manifest pin, icons, local assets and license copies')
} finally { rmSync(dir,{recursive:true,force:true}) }
