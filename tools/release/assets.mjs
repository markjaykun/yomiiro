import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { sha256, verifyManifest } from '../../scripts/inspect.mjs'

export function releaseNotes({version, previous, title, changelog}) {
  assert.equal(title, 'chore(main): release ' + version)
  for (const value of [version, previous]) assert.match(value, /^\d+\.\d+\.\d+$/)
  const before = previous.split('.').map(Number)
  const delta = version.split('.').map((n,i) => Number(n) - before[i])
  assert.ok(delta.find(n => n !== 0) > 0, 'Release version must increase')
  const [,heading,body] = changelog.split(/^## (.+)$/m)
  assert.equal(heading?.split(' ')[0], version, 'Expected newest changelog entry')
  assert.ok(body?.trim(), 'Empty release notes')
  return body.trim() + '\n'
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const git = (...args) => execFileSync('git',args,{encoding:'utf8'}).trim()
  const read = file => readFileSync(file,'utf8')
  const version = JSON.parse(read('package.json')).version
  assert.equal(git('rev-parse','HEAD'),process.env.GITHUB_SHA)
  const manifest = '.release-please-manifest.json'
  assert.deepEqual(git('diff','--name-only','HEAD^1','HEAD').split('\n').sort(),
    [manifest,'CHANGELOG.md','package-lock.json','package.json','safety/manifest.json'].sort())
  assert.equal(JSON.parse(read(manifest))['.'],version)
  const lock = JSON.parse(read('package-lock.json'))
  assert.equal(lock.version,version)
  assert.equal(lock.packages[''].version,version)
  const notes = releaseNotes({
    version, previous:JSON.parse(git('show','HEAD^1:'+manifest))['.'],
    title:process.env.RELEASE_TITLE, changelog:read('CHANGELOG.md'),
  })

  const zip = 'build/yomiiro-private.zip'
  execFileSync('unzip',['-tq',zip])
  verifyManifest(execFileSync('unzip',['-p',zip,'manifest.json']),version)
  const bytes = readFileSync(zip)
  const hash = sha256(bytes)
  assert.equal(read(zip+'.sha256').trim(),hash+'  yomiiro-private.zip')
  const name = 'yomiiro-'+version+'.zip'
  mkdirSync('build/release')
  writeFileSync('build/release/'+name,bytes)
  writeFileSync('build/release/'+name+'.sha256',hash+'  '+name+'\n')
  writeFileSync('build/release/notes.md',notes)
  console.log('version='+version)
  console.log('digest='+hash)
}
