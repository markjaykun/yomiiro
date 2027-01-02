import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { accessSync, constants, readFileSync, readdirSync } from 'node:fs'
import { isAbsolute, join, relative, sep } from 'node:path'
import { release } from 'node:os'

const versions = [
  ['CHROME_FLOOR_PATH', '158.0.8127.107'],
  ['CHROME_STABLE_PATH', '159.0.8154.59'],
]
for (const [key] of versions) {
  const executable = process.env[key]
  if (!executable || !isAbsolute(executable)) throw Error('Set an absolute ' + key)
  accessSync(executable, constants.X_OK)
}

const preview = process.argv.includes('--private')
const coverage = preview || process.argv.includes('--coverage')
const review = coverage || process.argv.includes('--review')
const reading = review || process.argv.includes('--reading')
const safety = reading || process.argv.includes('--safety')
const suites = safety ? ['database', 'access', 'recovery'] : ['browser']
if (reading) {
  suites.push('surface','inline','reading','repeated','tags','pointer')
  if (review) suites.push('snapshot','library','manage','disclosure','assistant','quick-tasks','scope','learning','batch','batch-lifecycle','journey')
  if (coverage) suites.push('local-html','embedded','pdf-sandbox','web-pdf','pdf-touch','pdf-view','pdf-reading','cross-source','manual-note')
  if (preview) suites.push('private-preview','restart','learning-restart')
  const hash = createHash('sha256')
  const root = 'build/safety'
  const paths = readdirSync(root,{withFileTypes:true,recursive:true})
    .filter(entry => entry.isFile())
    .map(entry => relative(root,join(entry.parentPath,entry.name)).split(sep).join('/'))
  for (const path of paths.sort())
    hash.update(path).update('\0').update(readFileSync(join(root,path)))
  console.log('Safety bundle',hash.digest('hex'))
}
console.log(preview ? 'Phase 5' : coverage ? 'Phase 4' : review ? 'Phase 3' : reading ? 'Phase 2' : safety ? 'Phase 1' : 'Phase 0', process.platform, release(), process.arch, process.version)
for (const [key, version] of versions) {
  for (const locale of ['en-US', 'ja-JP']) {
    console.log(version, locale)
    for (const suite of suites) {
      const run = spawnSync(process.execPath, ['tests/' + suite + '.mjs'], {
        stdio: 'inherit',
        env: {
          ...process.env,
          MANUAL_GRANT: '0',
          PROFILE_LAB: '1',
          STRICT_PROXY: '1',
          CHROME_PATH: process.env[key],
          EXPECT_CHROME: version,
          LAB_LOCALE: locale,
        },
      })
      if (run.error) throw run.error
      if (run.status !== 0) throw Error('Failed matrix cell ' + version + ' ' + locale)
    }
  }
}
console.log('PASS all four local matrix cells on', process.platform)
