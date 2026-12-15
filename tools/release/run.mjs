import './notes.mjs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { verifyManifest } from '../../scripts/inspect.mjs'
import { draftOptions, verifyTarget } from './guard.mjs'
import { GitHub, Manifest } from 'release-please'

const owner = 'markjaykun', repo = 'yomiiro'
const cwd = fileURLToPath(new URL('../../',import.meta.url))
const cli = (command,...args) => execFileSync(command,args,{cwd,encoding:'utf8'}).trim()
const api = path => JSON.parse(cli('gh','api','--hostname','github.com','repos/'+owner+'/'+repo+path))
const args = process.argv.slice(2)
const visibility = args[0] === '--public' ? 'public' : 'private'
if (visibility === 'public') args.shift()
const write = args.length === 1 && args[0] === '--draft'
assert.ok(!args.length || write,'Usage: run.mjs [--public] [--draft]')
const head = cli('git','rev-parse','HEAD')
function verify() {
  verifyTarget(api(''),api('/branches/main'),head,visibility)
  assert.equal(cli('git','branch','--show-current'),'main','Check out main')
  assert.equal(cli('git','status','--porcelain'),'','Use a clean checkout')
}
verify()
const github = await GitHub.create({owner,repo,defaultBranch:'main',
  token:process.env.GH_TOKEN || cli('gh','auth','token','--hostname','github.com')})
try {
  assert.equal(cli('git','rev-parse','--is-shallow-repository'),'false','Fetch complete history before drafting')
  const boundary = cli('git','log','-1','--first-parent','--format=%H','--','.release-please-manifest.json')
  const versionAtHead = JSON.parse(cli('git','show','HEAD:.release-please-manifest.json'))['.']
  const manifest = await Manifest.fromManifest(github,'main',undefined,undefined,draftOptions(versionAtHead,boundary))
  const proposals = await manifest.buildPullRequests()
  if (!proposals.length) console.log('No eligible release changes.')
  for (const pr of proposals) {
    assert.equal(pr.draft,true)
    const files = await github.buildChangeSet(pr.updates,'main')
    assert.deepEqual([...files.keys()].sort(),[
      '.release-please-manifest.json','CHANGELOG.md','package-lock.json','package.json','safety/manifest.json',
    ])
    const version = JSON.parse(files.get('safety/manifest.json').content).version
    verifyManifest(files.get('safety/manifest.json').content,version)
    assert.match(version,/^\d+\.\d+\.\d+$/)
    assert.equal(JSON.parse(files.get('package.json').content).version,version)
    assert.equal(JSON.parse(files.get('package-lock.json').content).version,version)
    assert.equal(JSON.parse(files.get('.release-please-manifest.json').content)['.'],version)
    console.log(pr.title.toString(),[...files.keys()])
  }
  if (write && proposals.length) {
    verify()
    const prs = await manifest.createPullRequests()
    if (!prs.length) {
      // An identical open draft is a successful no-op. An absent one is not.
      const ref = encodeURIComponent(owner + ':' + proposals[0].headRefName)
      const existing = api('/pulls?state=open&base=main&head=' + ref)
      assert.ok(existing.some(pr => pr.draft && pr.head.repo?.id === 1497286683 &&
        pr.title === proposals[0].title.toString()),'Missing expected draft')
      console.log('Existing draft is unchanged.')
    }
    for (const pr of prs) if (pr) console.log('Draft PR',pr.number)
  }
} catch {
  console.error('Release planning failed. Check authentication, branch state and version configuration.')
  process.exitCode = 1
}
