import { releaseNotes } from './assets.mjs'
import './notes.mjs'
import { readFileSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { verifyManifest } from '../../scripts/inspect.mjs'
import { draftOptions, verifyTarget } from './guard.mjs'
import { Manifest } from 'release-please'

const path = name => new URL('../../'+name,import.meta.url)
const read = name => readFileSync(path(name),'utf8')
const json = name => JSON.parse(read(name))
const current = json('safety/manifest.json')
const base = json('release-please-config.json')['bootstrap-sha']
assert.equal(json('package.json').private,true)
assert.equal(json('package.json').version,current.version)
assert.equal(json('package-lock.json').packages[''].version,current.version)
assert.equal(json('.release-please-manifest.json')['.'],current.version)

// Exercise the actual pinned strategy offline, without a token or any write API.
const github = {
  repository:{owner:'example',repo:'yomiiro',defaultBranch:'main'},
  getFileJson:async name => json(name),
  getFileContentsOnBranch:async name => ({parsedContent:read(name)}),
  async *releaseIterator() {},
  async *tagIterator() {},
  async *mergeCommitIterator() {
    yield {sha:'a'.repeat(40),message:'fix: synthetic reading regression',files:['src/example.ts']}
    yield {sha:base,message:'chore: historical boundary',files:['README.md']}
  },
}
const manifest = await Manifest.fromManifest(github,'main',undefined,undefined,draftOptions(current.version,base))
const proposals = await manifest.buildPullRequests()
assert.equal(proposals.length,1)
const [pr] = proposals
assert.equal(pr.draft,true)
const changes = new Map()
for (const {path:name,updater,createIfMissing} of pr.updates) {
  if (existsSync(path(name)) || createIfMissing)
    changes.set(name,updater.updateContent(existsSync(path(name)) ? read(name) : undefined))
}
const next = JSON.parse(changes.get('safety/manifest.json'))
const draftManifest = changes.get('safety/manifest.json')
verifyManifest(draftManifest,next.version)
assert.throws(() => verifyManifest(draftManifest,current.version))
assert.throws(() => verifyManifest(draftManifest.replace('"activeTab"','"history"'),next.version),/manifest changes/)
assert.throws(() => verifyManifest(draftManifest.replace(next.version,'0.1.65536'),'0.1.65536'))
const [major,minor,patch] = current.version.split('.').map(Number)
assert.equal(next.version,[major,minor,patch+1].join('.'))
assert.deepEqual(next,{...current,version:next.version})
for (const name of ['package.json','package-lock.json'])
  assert.equal(JSON.parse(changes.get(name)).version,next.version)
assert.equal(JSON.parse(changes.get('.release-please-manifest.json'))['.'],next.version)
const history = read('CHANGELOG.md')
const updated = changes.get('CHANGELOG.md')
function checkNotes(text, version, sha) {
  assert.ok(text.includes('## ' + version + ' ('))
  assert.ok(text.includes('/commit/' + sha))
  assert.ok(!text.includes('/compare/'))
}
checkNotes(pr.body.toString(),next.version,'a'.repeat(40))
const firstVersion = history.search(/^##+ v?[0-9\[]/m)
assert.ok(firstVersion > 0)
assert.ok(updated.endsWith(history.slice(firstVersion).trimEnd() + '\n'))
const entry = updated.slice(0,updated.indexOf(history.slice(firstVersion).trimEnd()))
assert.match(entry,/synthetic reading regression/)
checkNotes(entry,next.version,'a'.repeat(40))
assert.equal(updated.match(/^# Changelog$/gm)?.length,1)
assert.equal(json('release-please-config.json').packages['.']['skip-github-release'],true)
console.log('PASS offline draft PR, changelog and synchronized versions',next.version)

const branch = { protected:true, commit:{sha:base} }
for (const visibility of ['private','public']) {
  const remote = { id:1497286683, full_name:'markjaykun/yomiiro', default_branch:'main',
    visibility, private:visibility === 'private' }
  verifyTarget(remote,branch,base,visibility)
  for (const change of [{id:0},{full_name:'example/fork'},{default_branch:'other'},
      {visibility:'internal'},{private:!remote.private}])
    assert.throws(() => verifyTarget({...remote,...change},branch,base,visibility))
  assert.throws(() => verifyTarget(remote,branch,base,remote.private ? 'public' : 'private'))
  assert.throws(() => verifyTarget(remote,{...branch,protected:false},base,visibility))
  assert.throws(() => verifyTarget(remote,branch,'outdated',visibility))
}
console.log('PASS private and public release target checks')

// Simulate a merged, untagged draft followed by a new fix. The previous label
// remains on GitHub and must not block the second draft or repeat its notes.
const merged = 'b'.repeat(40)
const after = name => changes.get(name) ?? read(name)
let created
const subsequent = {
  ...github,
  getFileJson:async name => JSON.parse(after(name)),
  getFileContentsOnBranch:async name => ({parsedContent:after(name)}),
  async *mergeCommitIterator() {
    yield {sha:'c'.repeat(40),message:'fix: subsequent correction',files:['src/example.ts']}
    yield {sha:merged,message:'chore: version update',files:['.release-please-manifest.json']}
    yield* github.mergeCommitIterator()
  },
  async *pullRequestIterator(_branch,state) {
    if (state === 'MERGED') yield {number:1,labels:pr.labels,body:pr.body.toString()}
  },
  async createPullRequest(request,_branch,_message,updates,options) {
    assert.equal(options.draft,true)
    assert.ok(!created)
    created = {request,updates}
    return {...request,number:2}
  },
}
const following = await Manifest.fromManifest(subsequent,'main',undefined,undefined,draftOptions(next.version,merged))
await following.createPullRequests()
assert.deepEqual(pr.labels,['draft from ' + current.version])
assert.deepEqual(created.request.labels,['draft from ' + next.version])
const change = created.updates.find(u => u.path === 'CHANGELOG.md')
const second = change.updater.updateContent(updated)
const followingVersion = [major,minor,patch+2].join('.')
checkNotes(second.split('## ' + next.version + ' (')[0],followingVersion,'c'.repeat(40))
checkNotes(created.request.body.toString(),followingVersion,'c'.repeat(40))
assert.match(second,/subsequent correction/)
assert.equal(second.split('synthetic reading regression').length,updated.split('synthetic reading regression').length)
console.log('PASS second draft after an untagged merge, without repeated changes')

const release = {
  version:'0.2.0', previous:'0.1.9', title:'chore(main): release 0.2.0',
  changelog:'# Changelog\n\n## 0.2.0 (2026-01-01)\n\n### Features\n\n* Reading\n\n## 0.1.9\n\n* Older',
}
assert.equal(releaseNotes(release),'### Features\n\n* Reading\n')
for (const change of [
  {title:'fix: ordinary PR'}, {previous:'0.2.0'}, {previous:'1.0.0'},
  {changelog:'## 0.1.9\n* Older'}, {changelog:'## 0.2.0\n\n## 0.1.9\n* Older'},
]) assert.throws(() => releaseNotes({...release,...change}))
console.log('PASS release version, PR title and changelog boundaries')
