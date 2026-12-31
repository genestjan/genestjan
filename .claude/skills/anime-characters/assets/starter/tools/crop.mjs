// A close look from anywhere: node tools/crop.mjs <who> yaw,pitch,height,middle[,side] ... -> shots/<who>.png, three in a row
import { CAST } from '../src/cast.js';
import { open, view } from './stage.mjs';

const [who, ...views] = process.argv.slice(2);
if (!CAST.some((c) => c.id === who)) {
  console.error(`node tools/crop.mjs ${CAST.map((c) => c.id).join('|')} [yaw,pitch,height,middle ...]`);
  process.exit(1);
}
const s = await open({ who }),
  file = `shots/${who}.png`;
await s.sheet((views.length ? views : ['0', '-1.57', '3.14', '-0.6', '0.2,0.02,2.6,-1', '-0.8,0.05,2.6,-1']).map(view), { file });
console.log(file, s.say());
await s.close();
