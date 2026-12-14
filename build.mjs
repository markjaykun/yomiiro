import { build } from 'vite'
import { cp } from 'node:fs/promises'

for (const name of ['lab', 'reader']) {
  await build({
    configFile: false,
    define: { 'import.meta.url': 'undefined' },
    publicDir: name === 'lab' ? 'static' : false,
    build: {
      emptyOutDir: name === 'lab',
      target: 'chrome130',
      lib: {
        entry: 'src/' + name + '.ts',
        name,
        formats: ['iife'],
        fileName: () => name + '.js',
      },
    },
  })
}
await cp('node_modules/pdfjs-dist/LICENSE', 'dist/PDFJS-LICENSE.txt')
