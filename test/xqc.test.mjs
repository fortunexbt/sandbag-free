import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { recordShow, runDemo } from '../scripts/demo.mjs';

const script = readFileSync(new URL('../site/xqc', import.meta.url));
const fixture = fileURLToPath(new URL('./fixtures/cooked', import.meta.url));
const today = execFileSync('date', ['+%Y-%m-%d'], { encoding: 'utf8' }).trim();
const block = readFileSync(new URL('../site/sandbag-free.md', import.meta.url), 'utf8').replaceAll('{{DATE}}', today);

// Same way people run it: piped into sh.
const sh = (cwd, ...args) => spawnSync('sh', ['-s', '--', ...args], { cwd, input: script, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
const run = (cwd, ...args) => {
  const r = sh(cwd, ...args);
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stderr}`);
  return r.stdout;
};
const dir = () => mkdtempSync(join(tmpdir(), 'sandbag-test-'));
const repo = () => {
  const d = dir();
  cpSync(fixture, d, { recursive: true });
  execFileSync('git', ['init', '-q'], { cwd: d });
  return d;
};
const read = (d, f) => readFileSync(join(d, f), 'utf8');

/* one named file: the plain installer */

test('FILE: fresh install writes exactly the block, date stamped', () => {
  const d = dir();
  assert.match(run(d, 'AGENTS.md'), /installed at the top of AGENTS\.md/);
  assert.equal(read(d, 'AGENTS.md'), block);
});

test('FILE: keeps existing content below, and a second run changes nothing', () => {
  const d = dir();
  const original = '# My project\n\nUse pnpm.\n';
  writeFileSync(join(d, 'CLAUDE.md'), original);
  run(d, 'CLAUDE.md');
  const once = read(d, 'CLAUDE.md');
  assert.equal(once, `${block}\n${original}`);
  assert.match(run(d, 'CLAUDE.md'), /already has the block/);
  assert.equal(read(d, 'CLAUDE.md'), once);
});

test('FILE: a block you edited survives a rerun', () => {
  const d = dir();
  run(d, 'AGENTS.md');
  const edited = read(d, 'AGENTS.md').replace('## Owner direction: sandbag-free', '## Owner direction: sandbag-free\n\n12. My own rule.');
  writeFileSync(join(d, 'AGENTS.md'), edited);
  run(d, 'AGENTS.md');
  assert.equal(read(d, 'AGENTS.md'), edited);
});

test('FILE: a line that only mentions the markers is text, not a block', () => {
  const d = dir();
  const original = '# Proj\nThe block sits between `<!-- sandbag-free:start -->` and `<!-- sandbag-free:end -->`.\nkeep me 1\nkeep me 2\n';
  writeFileSync(join(d, 'AGENTS.md'), original);
  assert.match(run(d, 'AGENTS.md'), /installed/);
  assert.equal(read(d, 'AGENTS.md'), `${block}\n${original}`);
  run(d, '--remove', 'AGENTS.md');
  assert.equal(read(d, 'AGENTS.md'), original);
});

test('FILE: --remove gives back a file with no final newline exactly', () => {
  const d = dir();
  const original = '# My repo\nno newline at end';
  writeFileSync(join(d, 'AGENTS.md'), original);
  run(d, 'AGENTS.md');
  run(d, 'AGENTS.md', '--remove');
  assert.equal(read(d, 'AGENTS.md'), original);
});

test('FILE: YAML front matter stays first', () => {
  const d = dir();
  const original = '---\napplyTo: "**"\n---\nbody\n';
  writeFileSync(join(d, 'x.instructions.md'), original);
  run(d, 'x.instructions.md');
  assert.equal(read(d, 'x.instructions.md'), `---\napplyTo: "**"\n---\n${block}\nbody\n`);
  run(d, '--remove', 'x.instructions.md');
  assert.equal(read(d, 'x.instructions.md'), original);
});

test('FILE: the undo line quotes a path with spaces', () => {
  const d = dir();
  assert.match(run(d, "my notes/it's.md"), /--remove 'my notes\/it'\\''s\.md'$/m);
});

test('FILE: --remove restores the original bytes', () => {
  const d = dir();
  const original = '\n\nleading blanks survive\n';
  writeFileSync(join(d, 'AGENTS.md'), original);
  run(d, 'AGENTS.md');
  run(d, '--remove', 'AGENTS.md');
  assert.equal(read(d, 'AGENTS.md'), original);
  assert.match(run(d, '--remove', 'AGENTS.md'), /nothing to remove/);
});

test('FILE: refuses a start marker with no end marker, and changes nothing', () => {
  const d = dir();
  const broken = 'keep me\n<!-- sandbag-free:start -->\nhalf a block\nand everything after it\n';
  writeFileSync(join(d, 'AGENTS.md'), broken);
  for (const args of [['AGENTS.md'], ['--remove', 'AGENTS.md']]) {
    const r = sh(d, ...args);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /no end marker/);
    assert.equal(read(d, 'AGENTS.md'), broken);
  }
});

test('FILE: creates nested targets', () => {
  const d = dir();
  run(d, '.github/copilot-instructions.md');
  assert.ok(existsSync(join(d, '.github/copilot-instructions.md')));
});

/* the doctor */

test('doctor: counts the rot in the demo repo', () => {
  const out = run(repo());
  assert.match(out, /scanned {2}5 files, 36 lines/);
  assert.match(out, /^\s+8 {2}TODO \/ FIXME \/ HACK$/m);
  assert.match(out, /^\s+2 {2}stubs/m);
  assert.match(out, /^\s+3 {2}skipped tests$/m);
  assert.match(out, /^\s+4 {2}silenced checks$/m);
  assert.match(out, /^\s+20 {2}sandbag marks/m);
  assert.match(out, /worst {2}src\/billing\/refund\.ts +8/);
});

test('doctor: no agent files yet, so it creates AGENTS.md and a CLAUDE.md that imports it', () => {
  const d = repo();
  assert.match(run(d), /AGENTS\.md \(new\), CLAUDE\.md \(new, imports it\)/);
  assert.equal(read(d, 'AGENTS.md'), block);
  assert.equal(read(d, 'CLAUDE.md'), '@AGENTS.md\n');
});

test('doctor: a second run changes nothing, and agent files are never counted as rot', () => {
  const d = repo();
  const first = run(d);
  const files = ['AGENTS.md', 'CLAUDE.md'].map((f) => read(d, f));
  const second = run(d);
  assert.deepEqual(['AGENTS.md', 'CLAUDE.md'].map((f) => read(d, f)), files);
  assert.equal(second.match(/(\d+) {2}sandbag marks/)[1], first.match(/(\d+) {2}sandbag marks/)[1]);
});

test('doctor: installs into every existing agent file, skipping a CLAUDE.md that imports AGENTS.md', () => {
  const d = repo();
  writeFileSync(join(d, 'AGENTS.md'), 'be nice\n');
  writeFileSync(join(d, 'CLAUDE.md'), '@AGENTS.md\n');
  writeFileSync(join(d, 'GEMINI.md'), 'gemini rules\n');
  assert.match(run(d), /block on top of AGENTS\.md, GEMINI\.md$/m);
  assert.equal(read(d, 'AGENTS.md'), `${block}\nbe nice\n`);
  assert.equal(read(d, 'CLAUDE.md'), '@AGENTS.md\n');
  assert.equal(read(d, 'GEMINI.md'), `${block}\ngemini rules\n`);
});

test('doctor: --remove takes the block out of every file', () => {
  const d = repo();
  writeFileSync(join(d, 'AGENTS.md'), 'be nice\n');
  writeFileSync(join(d, 'GEMINI.md'), 'gemini rules\n');
  run(d);
  assert.match(run(d, '--remove'), /removed the block from AGENTS\.md GEMINI\.md/);
  assert.equal(read(d, 'AGENTS.md'), 'be nice\n');
  assert.equal(read(d, 'GEMINI.md'), 'gemini rules\n');
});

test('doctor: --scan writes nothing', () => {
  const d = repo();
  assert.match(run(d, '--scan'), /nothing changed/);
  assert.ok(!existsSync(join(d, 'AGENTS.md')));
});

test('doctor: --list gives file:line for every mark, sorted', () => {
  const lines = run(repo(), '--list').trim().split('\n');
  assert.equal(lines[0], 'README.md:3: TODO: write a readme');
  assert.ok(lines.includes("src/billing/refund.ts:8: throw new Error('not implemented');"));
  assert.ok(lines.every((l) => /^[^:]+:\d+: /.test(l)));
});

test('doctor: outside a git repo it says so and changes nothing', () => {
  const d = dir();
  const r = sh(d);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not inside a git repo/);
  assert.ok(!existsSync(join(d, 'AGENTS.md')));
});

test('site/demo.txt is the real output on the demo repo', () => {
  assert.equal(readFileSync(new URL('../site/demo.txt', import.meta.url), 'utf8'), runDemo());
});

test('site/show.txt is the real show on the demo repo', () => {
  const show = recordShow();
  assert.equal(readFileSync(new URL('../site/show.txt', import.meta.url), 'utf8'), show);
  for (const quip of ['CHAT, WHO LEFT THESE', 'BONK', 'VERDICT: BURNT TO A CRISP']) assert.ok(show.includes(quip), quip);
});

test('doctor.sh carries the current block', () => {
  execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/sync.mjs', import.meta.url)), '--check']);
});
