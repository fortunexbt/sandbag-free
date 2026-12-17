import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { recordShow, runDemo } from '../scripts/demo.mjs';

const script = readFileSync(new URL('../site/xqc', import.meta.url));
const source = script.toString('utf8');
const fixture = fileURLToPath(new URL('./fixtures/cooked', import.meta.url));
const today = execFileSync('date', ['+%Y-%m-%d'], { encoding: 'utf8' }).trim();
const block = readFileSync(new URL('../site/sandbag-free.md', import.meta.url), 'utf8').replaceAll('{{DATE}}', today);

// Same way people run it: piped into sh.
// UTF-8 on purpose: macOS sh (bash 3.2) misreads "$name…" there. HOME is an empty temp dir, so no test ever
// writes to this machine's real agent files.
const home = mkdtempSync(join(tmpdir(), 'xqc-home-'));
const env = { ...process.env, NO_COLOR: '1', LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8', HOME: home, CODEX_HOME: '', XDG_CONFIG_HOME: '' };
const sh = (cwd, ...args) => spawnSync('sh', ['-s', '--', ...args], { cwd, input: script, encoding: 'utf8', env });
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

test('doctor: counts the sandbags in the demo repo, code files only, one per line', () => {
  const out = run(repo());
  assert.match(out, /scanned {2}4 files, 33 lines of code/);
  assert.match(out, /^\s+7 {2}TODO \/ FIXME \/ HACK$/m);
  assert.match(out, /^\s+2 {2}stubs/m);
  assert.match(out, /^\s+3 {2}skipped tests$/m);
  assert.match(out, /^\s+4 {2}silenced checks$/m);
  assert.match(out, /^\s+2 {2}"for now"/m);
  assert.match(out, /^\s+18 {2}sandbags .*BURNT TO A CRISP/m);
  assert.match(out, /worst {2}src\/billing\/refund\.ts +8/);
});

test('doctor: prose, vendored code, a noqa with a code and a loop variable called now are not sandbags', () => {
  const d = dir();
  execFileSync('git', ['init', '-q'], { cwd: d });
  writeFileSync(join(d, 'NOTES.md'), 'TODO: this is prose\nfor now, docs\n');
  mkdirSync(join(d, '3rdparty'));
  writeFileSync(join(d, '3rdparty', 'lib.c'), '/* TODO vendored */\n');
  writeFileSync(join(d, 'ok.py'), 'import x  # noqa: E402\nfor now in range(3):\n    print(now)\nraise NotImplemented\n');
  assert.match(run(d, '--scan'), /^\s+0 {2}sandbags .*CLEAN/m);
  assert.equal(run(d, '--list'), '');
});

test('doctor: a marker only inside a string is not a sandbag; in a comment with an apostrophe, or as code, it is', () => {
  const d = dir();
  execFileSync('git', ['init', '-q'], { cwd: d });
  mkdirSync(join(d, 'fixtures'));
  writeFileSync(join(d, 'fixtures', 'f.ts'), '// TODO planted on purpose\n');
  writeFileSync(join(d, 'a.ts'), "const tick = ['// TODO: handle refunds', \"it.skip('x')\", `// for now`];\n// don't ship this, TODO\n");
  writeFileSync(join(d, 'b.kt'), 'fun pay(): Int = TODO("later")\n');
  writeFileSync(join(d, 'c.ts'), "throw new Error('not implemented');\n");
  const list = run(d, '--list').trim().split('\n');
  assert.deepEqual(list.slice(0, -1), ['[stub] c.ts:1: throw new Error(\'not implemented\');', '[todo] a.ts:2: // don\'t ship this, TODO', '[todo] b.kt:1: fun pay(): Int = TODO("later")']);
});

test('doctor: AGENTS.md only gets a CLAUDE.md that imports it', () => {
  const d = repo();
  writeFileSync(join(d, 'AGENTS.md'), 'be nice\n');
  assert.match(run(d), /injected {2}AGENTS\.md \(on top of 1 line of yours\), CLAUDE\.md \(new, imports it\)$/m);
  assert.equal(read(d, 'CLAUDE.md'), '@AGENTS.md\n');
});

test('doctor: every repo too, through the global file of each agent installed, and --remove gives each back', () => {
  const h = dir();
  for (const d of ['.claude', '.codex', '.config/opencode']) mkdirSync(join(h, d), { recursive: true });
  writeFileSync(join(h, '.claude', 'CLAUDE.md'), 'my global rules\n');
  const d = repo();
  const at = { ...env, HOME: h };
  const go = (...a) => spawnSync('sh', ['-s', '--', ...a], { cwd: d, input: script, encoding: 'utf8', env: at });
  assert.match(go().stdout, /injected .*~\/\.claude\/CLAUDE\.md, ~\/\.codex\/AGENTS\.md, ~\/\.config\/opencode\/AGENTS\.md$/m);
  assert.equal(read(h, '.claude/CLAUDE.md'), `${block}\nmy global rules\n`);
  assert.equal(read(h, '.codex/AGENTS.md'), block);
  assert.ok(!existsSync(join(h, '.gemini')), 'no gemini installed, so no gemini file');
  go('--remove');
  assert.equal(read(h, '.claude/CLAUDE.md'), 'my global rules\n');
  assert.ok(!existsSync(join(h, '.codex/AGENTS.md')) && !existsSync(join(h, '.config/opencode/AGENTS.md')));
});

test('doctor: --remove after a fresh run leaves the repo as it was', () => {
  const d = repo();
  run(d);
  assert.match(run(d, '--remove'), /deleted AGENTS\.md CLAUDE\.md/);
  assert.ok(!existsSync(join(d, 'AGENTS.md')) && !existsSync(join(d, 'CLAUDE.md')));
});

test('doctor: never writes through a symlink that leaves the repo', () => {
  const outside = dir();
  writeFileSync(join(outside, 'GLOBAL.md'), 'shared by every repo\n');
  const d = repo();
  writeFileSync(join(d, 'AGENTS.md'), 'be nice\n');
  symlinkSync(join(outside, 'GLOBAL.md'), join(d, 'GEMINI.md'));
  const r = sh(d);
  assert.equal(r.status, 0);
  assert.match(r.stderr, /skipped GEMINI\.md: it points outside this repo/);
  assert.equal(read(outside, 'GLOBAL.md'), 'shared by every repo\n');
});

test('doctor: a git grep that fails is an error, not a clean repo', () => {
  const d = repo();
  const bin = dir();
  const git = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  writeFileSync(join(bin, 'git'), `#!/bin/sh\ncase " $* " in *" grep "*) exit 128 ;; esac\nexec ${git} "$@"\n`);
  chmodSync(join(bin, 'git'), 0o755);
  const r = spawnSync('sh', ['-s', '--', '--scan'], { cwd: d, input: script, encoding: 'utf8', env: { ...env, PATH: `${bin}:${process.env.PATH}` } });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /git grep failed/);
});

test('--scan and --list take no FILE, so they can never install', () => {
  const d = dir();
  for (const flag of ['--scan', '--list']) {
    const r = sh(d, flag, 'AGENTS.md');
    assert.equal(r.status, 2);
    assert.ok(!existsSync(join(d, 'AGENTS.md')));
  }
});

test('a download cut short runs nothing', () => {
  const d = repo();
  const half = script.subarray(0, Math.floor(script.length * 0.6));
  spawnSync('sh', ['-s', '--'], { cwd: d, input: half, encoding: 'utf8', env });
  assert.ok(!existsSync(join(d, 'AGENTS.md')));
});

test('site/xqc never puts a non-ASCII character right after $name (bash 3.2 reads it as part of the name)', () => {
  const bad = source.split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => /\$[A-Za-z_][A-Za-z0-9_]*[^\x00-\x7f]/.test(l));
  assert.deepEqual(bad, []);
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
  assert.equal(second.match(/(\d+) {2}sandbags /)[1], first.match(/(\d+) {2}sandbags /)[1]);
});

test('doctor: installs into every existing agent file, skipping a CLAUDE.md that imports AGENTS.md', () => {
  const d = repo();
  writeFileSync(join(d, 'AGENTS.md'), 'be nice\n');
  writeFileSync(join(d, 'CLAUDE.md'), '@AGENTS.md\n');
  writeFileSync(join(d, 'GEMINI.md'), 'gemini rules\n');
  assert.match(run(d), /injected {2}AGENTS\.md \(on top of 1 line of yours\), GEMINI\.md \(on top of 1 line of yours\)$/m);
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

test('doctor: --list gives every sandbag as [kind] file:line, worst kind first, and the same count as the report', () => {
  const lines = run(repo(), '--list').trim().split('\n');
  const footer = lines.pop();
  assert.equal(lines[0], '[stub] api/legacy.py:5: raise NotImplementedError  # phase 2');
  assert.ok(lines.includes("[stub] src/billing/refund.ts:8: throw new Error('not implemented');"));
  assert.ok(lines.every((l) => /^\[(stub|skip|todo|mute|later)\] [^:]+:\d+: /.test(l)));
  assert.equal(lines.length, 18);
  assert.match(footer, /^# 18 sandbags\. Fix each one at its cause/);
});

test('doctor: --list keeps paths with colons whole', () => {
  const d = dir();
  execFileSync('git', ['init', '-q'], { cwd: d });
  writeFileSync(join(d, 'a:1:b.ts'), 'x\n// TODO real\n');
  assert.match(run(d, '--list'), /^\[todo\] a:1:b\.ts:2: \/\/ TODO real$/m);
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

test('site/show.txt and show-narrow.txt are the real show on the demo repo', () => {
  for (const [file, cols] of [['show.txt', 80], ['show-narrow.txt', 44]]) {
    const show = recordShow(cols);
    assert.equal(readFileSync(new URL(`../site/${file}`, import.meta.url), 'utf8'), show, file);
    for (const bit of ['SWARM IT HARD', 'BONK', 'VERDICT: BURNT TO A CRISP', 'every repo  claude codex gemini', 'ZERG IT', '\x1b]8889;bonk\x07']) assert.ok(show.includes(bit), `${file}: ${bit}`);
  }
});

test('the page reserves exactly the recordings\' size, so nothing jumps when the show starts', async () => {
  const { measure } = await import('../site/term.js');
  const css = readFileSync(new URL('../site/style.css', import.meta.url), 'utf8');
  for (const [file, cols] of [['show.txt', 80], ['show-narrow.txt', 44]]) {
    const rows = measure(readFileSync(new URL(`../site/${file}`, import.meta.url), 'utf8'), cols);
    assert.ok(css.includes(`aspect-ratio: ${cols * 12} / ${rows * 24};`), `style.css needs aspect-ratio: ${cols * 12} / ${rows * 24} for ${file}`);
  }
});

test('site/xqc carries the current block and face', () => {
  execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/sync.mjs', import.meta.url)), '--check']);
});
