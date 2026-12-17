import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../site/install.sh', import.meta.url));
const today = execFileSync('date', ['+%Y-%m-%d'], { encoding: 'utf8' }).trim();
const block = readFileSync(new URL('../site/sandbag-free.md', import.meta.url), 'utf8').replaceAll('{{DATE}}', today);

// Same way people run it: piped into sh.
const run = (cwd, ...args) => execFileSync('sh', ['-s', '--', ...args], { cwd, input: readFileSync(script), encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
const dir = () => mkdtempSync(join(tmpdir(), 'sandbag-test-'));

test('fresh install writes exactly the block, date stamped', () => {
  const d = dir();
  const out = run(d);
  assert.match(out, /installed at the top of AGENTS\.md/);
  const got = readFileSync(join(d, 'AGENTS.md'), 'utf8');
  assert.equal(got, block);
  assert.ok(!got.includes('{{DATE}}'));
});

test('keeps existing content below, and a second run changes nothing', () => {
  const d = dir();
  const original = '# My project\n\nUse pnpm.\n';
  writeFileSync(join(d, 'CLAUDE.md'), original);
  run(d, 'CLAUDE.md');
  const once = readFileSync(join(d, 'CLAUDE.md'), 'utf8');
  assert.equal(once, block + '\n' + original);
  assert.match(run(d, 'CLAUDE.md'), /refreshed/);
  assert.equal(readFileSync(join(d, 'CLAUDE.md'), 'utf8'), once);
});

test('--remove restores the original bytes', () => {
  const d = dir();
  const original = '\n\nleading blanks survive\n';
  writeFileSync(join(d, 'AGENTS.md'), original);
  run(d);
  run(d, '--remove');
  assert.equal(readFileSync(join(d, 'AGENTS.md'), 'utf8'), original);
  assert.match(run(d, '--remove'), /nothing to remove/);
});

test('refuses a start marker with no end marker, and changes nothing', () => {
  const d = dir();
  const broken = 'keep me\n<!-- sandbag-free:start -->\nhalf a block\nand everything after it\n';
  writeFileSync(join(d, 'AGENTS.md'), broken);
  assert.throws(() => run(d), /no end marker/);
  assert.equal(readFileSync(join(d, 'AGENTS.md'), 'utf8'), broken);
  assert.throws(() => run(d, '--remove'), /no end marker/);
  assert.equal(readFileSync(join(d, 'AGENTS.md'), 'utf8'), broken);
});

test('creates nested targets', () => {
  const d = dir();
  run(d, '.github/copilot-instructions.md');
  assert.ok(existsSync(join(d, '.github/copilot-instructions.md')));
});

test('install.sh carries the current block', () => {
  execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/sync.mjs', import.meta.url)), '--check']);
});
