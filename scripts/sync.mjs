// site/xqc carries two generated heredocs. This rewrites both from their sources:
//   SANDBAG_EOF  <- site/sandbag-free.md (the block, the only copy you edit)
//   FACE_EOF     <- site/face.txt (from art/xqc.png via scripts/face.sh)
// node scripts/sync.mjs          rewrite site/xqc
// node scripts/sync.mjs --check  exit 1 if site/xqc is stale
import { readFileSync, writeFileSync } from 'node:fs';

const sh = new URL('../site/xqc', import.meta.url);
const read = (f) => readFileSync(new URL(`../site/${f}`, import.meta.url), 'utf8').replace(/\n+$/, '');

const before = readFileSync(sh, 'utf8');
let after = before;
for (const [tag, body] of [['SANDBAG_EOF', read('sandbag-free.md')], ['FACE_EOF', read('face.txt')]]) {
  if (new RegExp(`^${tag}$`, 'm').test(body)) throw new Error(`${tag} source must not contain a ${tag} line`);
  const re = new RegExp(`(<<'${tag}'\\n)[\\s\\S]*?(^${tag}$)`, 'm');
  if (!re.test(after)) throw new Error(`site/xqc has no ${tag} heredoc`);
  after = after.replace(re, (_, a, b) => `${a}${body}\n${b}`);
}
if (after === before) process.exit(0);
if (process.argv.includes('--check')) {
  console.error('site/xqc is stale: run node scripts/sync.mjs');
  process.exit(1);
}
writeFileSync(sh, after);
console.log('synced site/xqc');
