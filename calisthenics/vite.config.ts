import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import preact from '@preact/preset-vite'

const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex').slice(0, 12)

/** Fills public/sw.js with what was built. The version comes from the contents, so an unchanged build gives an unchanged file. */
function serviceWorker(): Plugin {
  let out = ''
  return {
    name: 'calis-service-worker', apply: 'build',
    configResolved(c) { out = resolve(c.root, c.build.outDir) },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter(f => f.isFile())
        .map(f => relative(out, join(f.parentPath, f.name)).split(sep).join('/')).filter(f => f !== 'sw.js').sort()
      const hashes = (list: string[]) => Object.fromEntries(list.map(f => [f, sha(readFileSync(join(out, f)))]))
      const shell = hashes(files.filter(f => !f.startsWith('media/'))), media = hashes(files.filter(f => f.startsWith('media/') && !f.endsWith('.txt')))
      const template = readFileSync(join(out, 'sw.js'), 'utf8')
      writeFileSync(join(out, 'sw.js'), template
        .replace("'__VERSION__'", JSON.stringify(sha(JSON.stringify([template, shell, media]))))
        .replace('__SHELL__', () => JSON.stringify(Object.keys(shell)))
        .replace('__MEDIA__', () => JSON.stringify(media)))
    },
  }
}

export default defineConfig({
  base: '/calisthenics/',
  plugins: [preact(), serviceWorker()],
  build: { target: 'es2022', assetsInlineLimit: 0 },
  server: { port: 5173 },
})
