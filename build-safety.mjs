import { build } from 'vite'
import { appendFile, cp, readFile } from 'node:fs/promises'

const outDir = 'build/safety'
const entries = { access: 'access/popup', broker: 'access/broker', client: 'access/client', panel: 'panel/view', library: 'review/library',
  pdf:'pdf/view', 'pdf-sandbox': 'pdf/sandbox', recovery: 'recovery/view', 'recovery-worker': 'recovery/worker' }
for (const [name, path] of Object.entries(entries)) {
  await build({
    define: name === 'pdf-sandbox' ? { 'import.meta.url':'undefined' } : {},
    configFile: false, publicDir: name === 'access' ? 'safety' : false,
    build: {
      outDir, emptyOutDir: name === 'access', target: 'chrome158',
      lib: { entry: 'src/' + path + '.ts', name: name.replace('-', '_'), formats: ['iife'], fileName: () => name + '.js' },
    },
  })
}
await cp('node_modules/zod/LICENSE', outDir + '/ZOD-LICENSE.txt')
await cp('node_modules/pdfjs-dist/LICENSE', outDir + '/PDFJS-LICENSE.txt')
await cp('LICENSE', outDir + '/LICENSE.txt')

// Retain notices for generated decoder wrappers and their upstream projects.
for (const name of ['QCMS','OPENJPEG','JBIG2']) {
  for (const suffix of ['PDFJS_' + name,name]) {
    const file = 'LICENSE_' + suffix
    const license = await readFile('node_modules/pdfjs-dist/wasm/' + file,'utf8')
    await appendFile(outDir + '/THIRD-PARTY.txt','\n' + file + '\n' + license)
  }
}
