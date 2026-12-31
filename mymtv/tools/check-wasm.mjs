// Fails when the wasm has imports, misses an export, or needs more than Chrome 74 offers.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const file = process.argv[2];
const mod = new WebAssembly.Module(readFileSync(file));
const imports = WebAssembly.Module.imports(mod);
const names = WebAssembly.Module.exports(mod).map((e) => e.name);
const missing = ['memory', 'blood_alloc', 'blood_free', 'mm_open', 'mm_catalog', 'mm_send', 'mm_take'].filter((n) => !names.includes(n));
if (imports.length || missing.length) throw new Error(`imports: ${JSON.stringify(imports)}, missing: ${missing}`);

// Validating with every newer feature switched off proves nothing newer is left.
execFileSync('npx', ['--yes', '--package', 'binaryen@134.0.0', 'wasm-opt', file, '--mvp-features', '--enable-mutable-globals', '-o', '/dev/null'], { stdio: 'inherit' });
console.log(`${file}: ok, ${readFileSync(file).length} bytes, runs on Chrome 74`);
