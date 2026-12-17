// Runs xqc on test/fixtures/cooked (a demo repo) and writes what the landing page shows:
//   site/demo.txt  the plain report (the page's text alternative)
//   site/show.txt  the show, recorded with SANDBAG_RECORD=1 (the page replays it with term.js)
// node scripts/demo.mjs          rewrite both
// node scripts/demo.mjs --check  exit 1 if either is stale
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const xqc = fileURLToPath(new URL('../site/xqc', import.meta.url));
const fixture = fileURLToPath(new URL('../test/fixtures/cooked', import.meta.url));

function runOnFixture(env) {
  const dir = mkdtempSync(join(tmpdir(), 'sandbag-demo-'));
  try {
    cpSync(fixture, dir, { recursive: true });
    execFileSync('git', ['init', '-q'], { cwd: dir });
    return execFileSync('sh', [xqc], { cwd: dir, encoding: 'utf8', env: { ...process.env, ...env } });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export const runDemo = () => runOnFixture({ NO_COLOR: '1', SANDBAG_RECORD: '' });
export const recordShow = () => runOnFixture({ NO_COLOR: '', SANDBAG_RECORD: '1' });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let stale = false;
  for (const [name, make] of [['demo.txt', runDemo], ['show.txt', recordShow]]) {
    const out = new URL(`../site/${name}`, import.meta.url);
    const now = make();
    let before = '';
    try { before = readFileSync(out, 'utf8'); } catch {}
    if (now === before) continue;
    stale = true;
    if (!process.argv.includes('--check')) { writeFileSync(out, now); console.log(`wrote site/${name}`); }
  }
  if (stale && process.argv.includes('--check')) { console.error('site/demo.txt or site/show.txt is stale: run node scripts/demo.mjs'); process.exit(1); }
}
