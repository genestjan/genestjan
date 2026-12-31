// A project of its own with the three characters: node new-project.mjs <new or empty folder> ["<Name>"] [--port=5240]
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2),
  [folder, given] = args.filter((a) => !a.startsWith("--")),
  port = args.find((a) => a.startsWith("--port="))?.slice(7) ?? "5240",
  to = folder && resolve(folder);
if (
  !to ||
  !/^\d{4,5}$/.test(port) ||
  (existsSync(to) && readdirSync(to).length)
) {
  console.error(
    'usage: node new-project.mjs <new or empty folder> ["<Name>"] [--port=5240]',
  );
  process.exit(1);
}
const starter = join(
    dirname(fileURLToPath(import.meta.url)),
    "../assets/starter",
  ),
  slug = (given ?? basename(to)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'anime-characters', // prettier-ignore
  leave = /[\\/](node_modules|dist|shots)$/;
cpSync(starter, to, { recursive: true, filter: (f) => !leave.test(f) });
writeFileSync(join(to, ".gitignore"), "node_modules\ndist\nshots\n");
for (const f of ["package.json", "tools/stage.mjs"]) {
  const p = join(to, f);
  writeFileSync(
    p,
    readFileSync(p, "utf8")
      .replaceAll("5240", port)
      .replace('"name": "anime-characters"', `"name": "${slug}"`),
  );
}
mkdirSync(join(to, "notes"), { recursive: true });
writeFileSync(
  join(to, "notes/taste.md"),
  "# What the user likes and has turned down\n\nOne line each, with the reason. Read before every change, written at the end of every round.\n",
);
console.log(
  `${to}\nnext, in that folder: npm install, npm run dev, then open http://localhost:${port}/`,
);
