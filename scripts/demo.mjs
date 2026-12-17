// Runs xqc on test/fixtures/cooked (a demo repo) and writes what the landing page shows:
//   site/demo.txt  the plain report (the page's text alternative)
//   site/show.txt         the show in 80 columns, recorded with SANDBAG_RECORD=1 (the page replays it with term.js)
//   site/show-narrow.txt  the same in 44 columns, him on top (phones)
// node scripts/demo.mjs          rewrite both
// node scripts/demo.mjs --check  exit 1 if any is stale
// Recorded in a UTF-8 locale: macOS sh (bash 3.2) breaks on "$name…" there, and this is where a test sees it.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const xqc = fileURLToPath(new URL('../site/xqc', import.meta.url));
const fixture = fileURLToPath(new URL('../test/fixtures/cooked', import.meta.url));

// A made-up HOME with Claude Code, Codex and Gemini CLI installed: the demo injects every repo too, and never
// this machine's real agent files.
function runOnFixture(env) {
  const dir = mkdtempSync(join(tmpdir(), 'sandbag-demo-'));
  const home = mkdtempSync(join(tmpdir(), 'sandbag-home-'));
  try {
    cpSync(fixture, dir, { recursive: true });
    for (const d of ['.claude', '.codex', '.gemini']) mkdirSync(join(home, d));
    execFileSync('git', ['init', '-q'], { cwd: dir });
    return execFileSync('sh', [xqc], { cwd: dir, encoding: 'utf8', env: { ...process.env, HOME: home, CODEX_HOME: '', XDG_CONFIG_HOME: '', ...env } });
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(home, { recursive: true, force: true });
  }
}

const utf8 = { LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8' };
export const runDemo = () => runOnFixture({ ...utf8, NO_COLOR: '1', SANDBAG_RECORD: '' });
export const recordShow = (columns = 80) => runOnFixture({ ...utf8, NO_COLOR: '', SANDBAG_RECORD: '1', COLUMNS: String(columns) });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let stale = false;
  for (const [name, make] of [['demo.txt', runDemo], ['show.txt', () => recordShow(80)], ['show-narrow.txt', () => recordShow(44)]]) {
    const out = new URL(`../site/${name}`, import.meta.url);
    const now = make();
    let before = '';
    try { before = readFileSync(out, 'utf8'); } catch {}
    if (now === before) continue;
    stale = true;
    if (!process.argv.includes('--check')) { writeFileSync(out, now); console.log(`wrote site/${name}`); }
  }
  if (stale && process.argv.includes('--check')) { console.error('site/demo.txt or a show recording is stale: run node scripts/demo.mjs'); process.exit(1); }
}
