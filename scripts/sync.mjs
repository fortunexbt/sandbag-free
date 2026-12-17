// site/sandbag-free.md is the only copy you edit. This writes it into site/install.sh.
// node scripts/sync.mjs          rewrite install.sh
// node scripts/sync.mjs --check  exit 1 if install.sh is stale
import { readFileSync, writeFileSync } from 'node:fs';

const md = new URL('../site/sandbag-free.md', import.meta.url);
const sh = new URL('../site/install.sh', import.meta.url);
const block = readFileSync(md, 'utf8').replace(/\n+$/, '');
if (/^SANDBAG_EOF$/m.test(block)) throw new Error('block must not contain a SANDBAG_EOF line');

const before = readFileSync(sh, 'utf8');
const after = before.replace(/(<<'SANDBAG_EOF'\n)[\s\S]*?(\nSANDBAG_EOF\n)/, (_, a, b) => a + block + b);
if (after === before) process.exit(0);
if (process.argv.includes('--check')) {
  console.error('site/install.sh is stale: run node scripts/sync.mjs');
  process.exit(1);
}
writeFileSync(sh, after);
console.log('synced site/install.sh');
