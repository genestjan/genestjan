#!/usr/bin/env node
// Writes the build fingerprint into <folder>/sw.js, so browsers fetch a new offline copy.
// Run it on the folder that gets published, after catalog.gz is in place:
//   node tools/stamp-sw.mjs <folder> [--strict]     --strict: fail if any listed file is missing
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [folder, flag] = process.argv.slice(2);
if (!folder) throw new Error('usage: stamp-sw.mjs <folder> [--strict]');
const file = join(folder, 'sw.js');
const line = /^var VERSION = '[^']*';$/m;
const sw = readFileSync(file, 'utf8');
if (!line.test(sw)) throw new Error(file + ' has no VERSION line');
const assets = [.../var ASSETS = \[([\s\S]*?)\];/.exec(sw)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

const hash = createHash('sha256').update(sw.replace(line, ''));
const missing = [];
for (const name of assets) {
  const path = join(folder, name);
  if (existsSync(path)) hash.update(name + '\0').update(readFileSync(path));
  else missing.push(name);
}
if (missing.length) {
  console.warn('stamp-sw: not there yet: ' + missing.join(', '));
  if (flag === '--strict') process.exit(1);
}
const version = hash.digest('hex').slice(0, 12);
writeFileSync(file, sw.replace(line, `var VERSION = '${version}';`));
console.log('stamp-sw: ' + version);
