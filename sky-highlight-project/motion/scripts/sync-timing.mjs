// Copies impact_s, finale_start_s, end_s, silver_hold_end_s, flip_start_s, flip_end_s, boom_start_s, boom_hit_s from ../work/timing.json into src/timing.override.json.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const src = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(here, '../../work/timing.json');
const dst = path.resolve(here, '../src/timing.override.json');
if (!fs.existsSync(src)) {
  console.log('no work/timing.json, keeping', dst);
  process.exit(0);
}
const j = JSON.parse(fs.readFileSync(src, 'utf8'));
const out = {};
for (const k of ['impact_s', 'finale_start_s', 'end_s', 'silver_hold_end_s', 'flip_start_s', 'flip_end_s', 'boom_start_s', 'boom_hit_s']) if (typeof j[k] === 'number') out[k] = j[k];
fs.writeFileSync(dst, JSON.stringify(out, null, 2) + '\n');
console.log('wrote', dst, out);
