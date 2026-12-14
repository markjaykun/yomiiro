import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { sha256 } from './inspect.mjs'

// Compare the tested working build against two independent installs.
// Never copy a Chrome profile, local documents, Git metadata or cached outputs.
const name = 'build/yomiiro-private.zip'
const expected = readFileSync(name)
for (let i=1; i<=2; i++) {
  const cwd = mkdtempSync(join(tmpdir(),'yomiiro-rebuild-'))
  try {
    for (const path of ['.npmrc','package.json','package-lock.json','tsconfig.json',
      'build-safety.mjs','LICENSE','src','safety','scripts'])
      cpSync(path,join(cwd,path),{recursive:true})
    for (const args of [['ci','--ignore-scripts','--no-audit'],['run','package:private']])
      execFileSync(process.execPath,[process.env.npm_execpath,...args],{cwd,stdio:'inherit'})
    assert.ok(expected.equals(readFileSync(join(cwd,name))),'Different private ZIP on rebuild '+i)
  } finally { rmSync(cwd,{recursive:true,force:true}) }
}
console.log('PASS two clean installs match private ZIP',sha256(expected))
