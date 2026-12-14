// Explicit Windows-only setup. Never imported by the packaged extension.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

if (process.platform !== 'win32' || process.arch !== 'x64') {
  throw Error('This setup requires Windows x64')
}
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const cache = resolve('.local', 'chrome-for-testing')
const system = join(process.env.SystemRoot, 'System32')
mkdirSync(cache, { recursive: true })

async function chrome(version, sha256) {
  const archive = join(cache, version + '.zip')
  const dir = join(cache, version)
  if (!existsSync(archive)) {
    const url = 'https://storage.googleapis.com/chrome-for-testing-public/' +
      version + '/win64/chrome-win64.zip'
    execFileSync(join(system, 'curl.exe'),
      ['--fail', '--silent', '--show-error', '--retry', '2', '--output', archive, url],
      { stdio: 'inherit' })
  }
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(archive)) hash.update(chunk)
  if (hash.digest('hex') !== sha256) throw Error('Archive checksum mismatch ' + version)
  mkdirSync(dir, { recursive: true })
  execFileSync(join(system, 'tar.exe'), ['-xf', archive, '-C', dir], { stdio: 'inherit' })
  return join(dir, 'chrome-win64', 'chrome.exe')
}

process.env.CHROME_FLOOR_PATH = await chrome('158.0.8127.107',
  'd0a7815ae8a34213d3ebf1a212f012b19465d85d2d1518158e3fe27126214337')
process.env.CHROME_STABLE_PATH = await chrome('159.0.8154.59',
  '111c3b64dde36b711af2b676d7a36ed224f7de9cce7f59690b272e5809b7716d')
const task = process.env.YOMIIRO_SUITE === 'phase5' ? 'npm run test:phase5'
  : process.env.YOMIIRO_SUITE === 'phase4' ? 'npm run test:phase4'
  : process.env.YOMIIRO_SUITE === 'phase3' ? 'npm run test:phase3'
  : process.env.YOMIIRO_SUITE === 'phase2' ? 'npm run test:phase2'
  : process.env.YOMIIRO_SUITE === 'phase1' ? 'npm run test:phase1' : 'npm run test:phase0'
execFileSync(join(system, 'cmd.exe'), ['/d', '/c', task], { stdio: 'inherit' })
