// One more character in a project: node new-character.mjs <id> "<Name>" [--hue=270] [--project=<folder>]
// She begins as Clover in another colour, with a hair file of her own, and stands in the selector at once. What makes her somebody else comes after that: references/new-character.md
// hue: what green becomes. 0 red, 30 orange, 60 yellow, 200 sky, 270 violet, 330 pink
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const args = process.argv.slice(2),
  option = (n) =>
    args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3),
  [id, name] = args.filter((a) => !a.startsWith("--")),
  dir = resolve(option("project") ?? "."),
  hue = Number(option("hue") ?? 270),
  stop = (why) => {
    console.error(why);
    process.exit(1);
  };
if (
  !/^[a-z]+$/.test(id ?? "") ||
  !name ||
  /['"\\<>&]/.test(name) ||
  !(hue >= 0 && hue < 360)
)
  stop(
    'usage: node new-character.mjs <id, small letters> "<Name>" [--hue=0..359] [--project=<folder>]',
  );
const cast = join(dir, "src/cast.js"),
  twins = join(dir, "tools/twins.mjs");
if (!existsSync(cast) || !existsSync(twins))
  stop(`${dir} is not a project of this skill: start one with new-project.mjs`);
const line = readFileSync(cast, "utf8"),
  list = readFileSync(twins, "utf8");
if (
  line.includes(`id: '${id}'`) ||
  existsSync(join(dir, `public/hair/${id}.json`))
)
  stop(`${id} is there already`);

const hex = (h, s, l) => {
    const a = s * Math.min(l, 1 - l),
      f = (n) => {
        const k = (n + h / 30) % 12;
        return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); // prettier-ignore
      };
    return `#${f(0)}${f(8)}${f(4)}`;
  },
  put = (file, text, before, more) => {
    const i = text.lastIndexOf(before);
    if (i < 0) stop(`${file} has changed, add her there by hand`);
    return text.slice(0, i) + more + text.slice(i);
  };
const nextTwins = put(twins, list, '};', `  ${id}: { wheel: [${(hue + 14) % 360}, 28] },\n`),
  nextCast = put(cast, line, '];\n\nexport const byId', `  {
    id: '${id}',
    name: '${name}',
    colour: '${hex(hue, 0.78, 0.66)}',
    halo: 'moon',
    earrings: 'chain',
    sticker: null,
    hello: 'sweet',
    load: () => import('./person.js?${id}'),
    emblem: '<path d="M0-11 11 0 0 11-11 0Z"/>',
  },
`); // prettier-ignore
writeFileSync(twins, nextTwins);
writeFileSync(cast, nextCast);
copyFileSync(
  join(dir, "public/hair/clover.json"),
  join(dir, `public/hair/${id}.json`),
);
console.log(
  `${name} is in the selector (a running dev server has to be started again). Now make her somebody: references/new-character.md`,
);
