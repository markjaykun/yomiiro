import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { GitHub, Manifest } from 'release-please'

const owner = 'markjaykun', repo = 'yomiiro'
const cwd = fileURLToPath(new URL('../../',import.meta.url))
const cli = (command,...args) => execFileSync(command,args,{cwd,encoding:'utf8'}).trim()
const api = path => JSON.parse(cli('gh','api','--hostname','github.com','repos/'+owner+'/'+repo+path))
const write = process.argv[2] === '--draft'
assert.ok(process.argv.length === (write ? 3 : 2),'Use no arguments for preview or --draft for a PR')
const head = cli('git','rev-parse','HEAD')
function verify() {
  const remote = api('')
  assert.ok(remote.id === 1497286683 && remote.private && remote.default_branch === 'main','Only private main is supported')
  const branch = api('/branches/main')
  assert.ok(branch.protected && branch.commit.sha === head,'Use the current protected main')
  assert.equal(cli('git','status','--porcelain'),'','Use a clean checkout')
}
verify()
const github = await GitHub.create({owner,repo,defaultBranch:'main',
  token:cli('gh','auth','token','--hostname','github.com')})
try {
  const manifest = await Manifest.fromManifest(github,'main')
  const proposals = await manifest.buildPullRequests()
  if (!proposals.length) console.log('No eligible release changes.')
  for (const pr of proposals) {
    assert.equal(pr.draft,true)
    const files = await github.buildChangeSet(pr.updates,'main')
    const version = JSON.parse(files.get('safety/manifest.json').content).version
    assert.match(version,/^\d+\.\d+\.\d+$/)
    assert.equal(JSON.parse(files.get('package.json').content).version,version)
    assert.equal(JSON.parse(files.get('package-lock.json').content).version,version)
    assert.equal(JSON.parse(files.get('.release-please-manifest.json').content)['.'],version)
    console.log(pr.title.toString(),[...files.keys()])
  }
  if (write && proposals.length) {
    verify()
    const prs = await manifest.createPullRequests()
    for (const pr of prs) if (pr) console.log('Draft PR',pr.number)
  }
} catch {
  console.error('Release planning failed. Check authentication, branch state and version configuration.')
  process.exitCode = 1
}
