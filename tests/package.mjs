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
  writeFileSync(join(dir,'private.txt'),'synthetic')
  assert.throws(() => inspect(dir),/Unexpected package contents/)
  console.log('PASS package inventory, manifest pin, local assets and license copies')
} finally { rmSync(dir,{recursive:true,force:true}) }
