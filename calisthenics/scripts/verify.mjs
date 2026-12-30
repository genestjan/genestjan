// Runs every check. Independent ones run side by side; the build and browser tests come last.
import { spawn } from 'node:child_process'
const run = (name, cmd) => new Promise(ok => {
  const t = Date.now(), p = spawn(cmd, { shell: true, env: { ...process.env, FORCE_COLOR: '0' } }); let out = ''
  p.stdout.on('data', d => { out += d }); p.stderr.on('data', d => { out += d })
  p.on('close', code => { console.log(`${code ? 'FAIL' : 'pass'}  ${name}  ${((Date.now() - t) / 1000).toFixed(1)} s`); if (code) console.log(out.split('\n').slice(-60).join('\n')); ok(!code) })
})
const first = await Promise.all([run('types', 'npm run -s typecheck'), run('engine source', 'npm run -s test:engine'), run('engine file', 'npm run -s test:wasm'), run('content', 'npm run -s test:content'), run('units', 'npm run -s test:unit')])
const ok = first.every(Boolean) && await run('browser', 'npm run -s test:e2e')
process.exit(ok ? 0 : 1)
