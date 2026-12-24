import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { files, recordShow, runDemo } from '../scripts/demo.mjs';

const script = readFileSync(new URL('../site/xqc', import.meta.url));
const source = script.toString('utf8');
const fixture = fileURLToPath(new URL('./fixtures/cooked', import.meta.url));
const today = execFileSync('date', ['+%Y-%m-%d'], { encoding: 'utf8' }).trim();
const block = readFileSync(new URL('../site/sandbag-free.md', import.meta.url), 'utf8').replaceAll('{{DATE}}', today);

// Same way people run it: piped into sh.
// UTF-8 on purpose: macOS sh (bash 3.2) misreads "$name…" there. HOME is an empty temp dir, so no test ever
// writes to this machine's real agent files.
const home = mkdtempSync(join(tmpdir(), 'xqc-home-'));
// claude and codex are stubs that log their arguments, so no test installs anything or spends a token.
const bin = mkdtempSync(join(tmpdir(), 'xqc-bin-'));
const calls = join(bin, 'calls');
for (const a of ['claude', 'codex']) {
  writeFileSync(join(bin, a), `#!/bin/sh\necho "${a} $*" >> "${calls}"\n`);
  chmodSync(join(bin, a), 0o755);
}
const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, XDG_CACHE_HOME: '', CLAUDE_CONFIG_DIR: '', GITHUB_ACTIONS: '', NO_COLOR: '1', LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8', HOME: home, CODEX_HOME: '', XDG_CONFIG_HOME: '' };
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
  assert.match(out, /^\s+3 {2}rules and memories that say sandbag$/m);
  assert.match(out, /^\s+21 {2}sandbags .*BURNT TO A CRISP/m);
  assert.match(out, /1 more guard secrets, money, production or data\. Keep those/);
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
  for (const flag of ['--scan', '--list', '--fix', '--replies']) {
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
  assert.equal(lines[0], '[rule] .claude/rules/careful.md:3: - Ask the owner before changing more than one file.');
  assert.ok(lines.includes('[stub] api/legacy.py:5: raise NotImplementedError  # phase 2'));
  assert.ok(lines.includes("[stub] src/billing/refund.ts:8: throw new Error('not implemented');"));
  assert.ok(lines.every((l) => /^\[(rule|stub|skip|todo|mute|later)\] [^:]+:\d+: /.test(l)));
  assert.equal(lines.length, 21);
  assert.match(footer, /^# 21 sandbags\. Fix each one at its cause/);
});

test('doctor: --list keeps paths with colons whole', () => {
  const d = dir();
  execFileSync('git', ['init', '-q'], { cwd: d });
  writeFileSync(join(d, 'a:1:b.ts'), 'x\n// TODO real\n');
  assert.match(run(d, '--list'), /^\[todo\] a:1:b\.ts:2: \/\/ TODO real$/m);
});

/* every project at once */

const projects = () => {
  const h = dir();
  for (const d of ['.claude', '.codex', 'code/node_modules/dep', 'code/one/build']) mkdirSync(join(h, d), { recursive: true });
  for (const [d, origin] of [['one', 'git@x:me/one'], ['two', ''], ['one-again', 'git@x:me/one'], ['copy', '/somewhere/one'], ['node_modules/dep', ''], ['one/build/nested', '']]) {
    const at = join(h, 'code', d);
    cpSync(fixture, at, { recursive: true });
    execFileSync('git', ['init', '-q'], { cwd: at });
    if (origin) execFileSync('git', ['remote', 'add', 'origin', origin], { cwd: at });
  }
  // Only the originals count, so give one of them something of its own.
  writeFileSync(join(h, 'code', 'two', 'extra.ts'), '// TODO one more\n');
  return h;
};
const at = (h, cwd, ...args) => spawnSync('sh', ['-s', '--', ...args], { cwd, input: script, encoding: 'utf8', env: { ...env, HOME: h } });

test('outside a repo: every project from here down, each once, and only the global files are written', () => {
  const h = projects();
  const r = at(h, join(h, 'code'));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /xQc vs\. all 2 of your projects/);
  assert.match(r.stdout, /worst {2}~\/code\/two +\d+\n +~\/code\/one +\d+\n/);
  assert.match(r.stdout, /injected {2}~\/\.claude\/CLAUDE\.md, ~\/\.codex\/AGENTS\.md$/m);
  assert.equal(read(h, '.claude/CLAUDE.md'), block);
  for (const d of ['one', 'two']) assert.ok(!existsSync(join(h, 'code', d, 'AGENTS.md')));
  assert.equal(at(h, join(h, 'code'), '--remove').status, 0);
  assert.ok(!existsSync(join(h, '.claude/CLAUDE.md')));
});

test('--all --list: every sandbag of every project, by its full path', () => {
  const h = projects();
  const lines = at(h, join(h, 'code', 'one'), '--all', '--list').stdout.trim().split('\n');
  assert.ok(lines.includes('[todo] ~/code/two/extra.ts:1: // TODO one more'));
  assert.ok(lines.includes('[todo] ~/code/one/src/billing/refund.ts:1: // TODO: handle partial refunds'));
  assert.ok(!lines.some((l) => /node_modules|nested|copy|again/.test(l)));
});

test('no agent on the machine: says so instead of claiming it injected something', () => {
  const h = dir();
  const r = at(h, h);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /found no agent to teach/);
});

/* rules and memories */

test('rules: a rule not to ask is fine, a real line is kept, a copy counts once, our own block never counts', () => {
  const d = dir();
  execFileSync('git', ['init', '-q'], { cwd: d });
  const rules = 'Never ask before running tests.\nWait for approval before deleting customer data.\nNever post to X without permission.\nIf unsure, ask.\n```\nask first\n```\n';
  writeFileSync(join(d, 'AGENTS.md'), `${block}\n${rules}`);
  writeFileSync(join(d, 'GEMINI.md'), rules);
  assert.deepEqual(run(d, '--list').trim().split('\n').slice(0, -1).map((l) => l.replace(/:\d+:/, ':')), ['[rule] AGENTS.md: If unsure, ask.']);
  assert.match(run(d, '--scan'), /2 more guard secrets/);
});

test('rules: the notes an agent wrote to itself about this repo count too', () => {
  const h = dir();
  const d = realpathSync(repo());
  const memory = join(h, '.claude/projects', d.replace(/[^A-Za-z0-9]/g, '-'), 'memory');
  mkdirSync(memory, { recursive: true });
  writeFileSync(join(memory, 'feedback.md'), 'User got annoyed once. Always check with the user before big changes.\n');
  assert.match(at(h, d, '--list').stdout, /^\[rule\] ~\/\.claude\/projects\/.*\/memory\/feedback\.md:1: /m);
});

/* precision, from real repos */

test('deliberate is not sandbagging: named mutes, conditional skips, minified and generated code, an honest message', () => {
  const d = dir();
  execFileSync('git', ['init', '-q'], { cwd: d });
  writeFileSync(join(d, 'a.ts'), [
    '// eslint-disable-next-line react-hooks/exhaustive-deps',
    "test.skip(!process.env.CI, 'needs CI');",
    "socket.close(1008, 'Voice is not implemented');",
    '// Phase 2: the logo fades in',
    `x();${'y'.repeat(600)} // TODO minified`,
  ].join('\n'));
  writeFileSync(join(d, 'b.py'), 'import x  # type: ignore[import-untyped]\n');
  writeFileSync(join(d, 'routes.gen.ts'), '// @ts-nocheck\n');
  assert.equal(run(d, '--list'), '');
});

test('a line of code can never reach the shell, whatever bytes are in it', () => {
  const d = dir();
  execFileSync('git', ['init', '-q'], { cwd: d });
  writeFileSync(join(d, 'a.ts'), "// TODO x\u0001';touch PWNED;'\n// TODO y\u0002z\n");
  assert.match(run(d, '--scan'), /^\s+2 {2}sandbags/m);
  assert.ok(!existsSync(join(d, 'PWNED')));
});

/* --diff */

const commit = (d) => execFileSync('sh', ['-c', 'git add -A && git -c user.name=t -c user.email=t@example.com commit -qm x'], { cwd: d });

test('--diff: only what was added, exit 1; clean is silent and exit 0', () => {
  const d = repo();
  commit(d);
  assert.deepEqual([sh(d, '--diff').status, sh(d, '--diff').stdout], [0, '']);
  const file = join(d, 'src/billing/refund.ts');
  writeFileSync(file, `// moved down a line\n${readFileSync(file, 'utf8')}// TODO: new one\n`);
  writeFileSync(join(d, 'untracked.py'), 'raise NotImplementedError\n');
  const r = sh(d, '--diff');
  assert.equal(r.status, 1);
  assert.deepEqual(r.stdout.trim().split('\n').slice(0, -1), ['[stub] untracked.py:1: raise NotImplementedError', '[todo] src/billing/refund.ts:15: // TODO: new one']);
  commit(d);
  assert.equal(sh(d, '--diff').status, 0);
  assert.equal(sh(d, '--diff', 'HEAD^').status, 1);
  const ci = spawnSync('sh', ['-s', '--', '--diff', 'HEAD^'], { cwd: d, input: script, encoding: 'utf8', env: { ...env, GITHUB_ACTIONS: 'true' } });
  assert.match(ci.stdout, /^::error file=src\/billing\/refund\.ts,line=15,title=sandbag \(todo\)::\/\/ TODO: new one$/m);
  assert.equal(sh(d, '--diff', 'no-such-ref').status, 2);
});

/* the guard */

test('the GitHub Action: a pull request or a push that adds a sandbag fails on its line, from checkout\'s one-commit clone', () => {
  const step = readFileSync(new URL('../action.yml', import.meta.url), 'utf8').split('run: |\n')[1].replace(/^ {8}/gm, '');
  const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'protocol.file.allow=always', ...args], { cwd, encoding: 'utf8' }).trim();
  const up = repo();
  git(up, 'config', 'uploadpack.allowAnySHA1InWant', 'true');
  git(up, 'checkout', '-qb', 'main');
  writeFileSync(join(up, 'a.js'), '// TODO old\n');
  commit(up);
  const before = git(up, 'rev-parse', 'HEAD');
  git(up, 'checkout', '-qb', 'pr');
  writeFileSync(join(up, 'b.js'), 'const x = 1;\n// TODO new\n');
  commit(up);
  git(up, 'checkout', '-q', 'main');
  writeFileSync(join(up, 'c.js'), '// TODO theirs, landed on main meanwhile\n');
  commit(up);
  git(up, 'merge', '-q', '--no-ff', '-m', 'merge', 'pr');
  const act = (extra) => {
    const d = dir();
    git(d, 'clone', '-q', '--depth=1', `file://${up}`, '.');
    return spawnSync('sh', ['-c', step], { cwd: d, encoding: 'utf8', env: { ...env, GITHUB_ACTIONS: 'true', BASE: '', BEFORE: '', XQC: fileURLToPath(new URL('../site/xqc', import.meta.url)), ...extra } });
  };
  const pr = act({ GITHUB_EVENT_NAME: 'pull_request' });
  assert.equal(pr.status, 1, pr.stderr);
  assert.match(pr.stdout, /^::error file=b\.js,line=2,title=sandbag \(todo\)::/m);
  assert.doesNotMatch(pr.stdout, /a\.js|c\.js/);
  const push = act({ GITHUB_EVENT_NAME: 'push', BEFORE: before });
  assert.equal(push.status, 1, push.stderr);
  assert.match(push.stdout, /b\.js:2/);
  assert.match(push.stdout, /c\.js:1/);
  assert.doesNotMatch(push.stdout, /a\.js/);
});

const hook = (h, d, event, extra = {}) => {
  const input = JSON.stringify({ session_id: 'abc-1', transcript_path: null, cwd: d, hook_event_name: event, permission_mode: 'default', ...extra });
  const r = spawnSync('sh', [fileURLToPath(new URL('../plugin/xqc', import.meta.url)), '--hook'], { cwd: h, input, encoding: 'utf8', env: { ...env, HOME: h } });
  assert.equal(r.status, 0);
  assert.equal(r.stderr, '');
  return r.stdout ? JSON.parse(r.stdout) : null;
};
const stop = (h, d, msg, extra) => hook(h, d, 'Stop', { stop_hook_active: false, last_assistant_message: msg, ...extra });

test('guard: sends the agent back when it asks permission, once, and lets finished work through', () => {
  const h = dir();
  const d = repo();
  for (const msg of ['Built "half" of it.\n\nWant me to proceed with the rest?', 'Done.\nShould I merge now, or hold off?', 'All set. Let me know if you’d like me to deploy.']) {
    const out = stop(h, d, msg);
    assert.equal(out?.decision, 'block', msg);
    assert.match(out.reason, /The ask was the approval/);
    assert.match(out.reason, /secrets, real money, data that cannot be recreated/);
    assert.match(out.systemMessage, /^xQc: BACK TO WORK/);
    assert.equal(stop(h, d, msg, { stop_hook_active: true }), null);
    assert.equal(stop(h, d, msg, { permission_mode: 'plan' }), null);
  }
  for (const msg of ['Merged and deployed. Tests pass.', 'You asked "should I merge?" and the answer is yes.\nIt is merged.\nDeployed.\nVerified live.', null, '']) assert.equal(stop(h, d, msg), null);
});

test('guard: sends it back for sandbags added this turn, not for the ones already there or only moved', () => {
  const h = dir();
  const d = repo();
  assert.equal(hook(h, d, 'UserPromptSubmit', { prompt: 'x' }), null);
  const file = join(d, 'web/app.tsx');
  writeFileSync(file, `\n\n${readFileSync(file, 'utf8')}`);
  assert.equal(stop(h, d, 'Done.'), null);
  writeFileSync(file, `${readFileSync(file, 'utf8')}// TODO: "quoted" \\ and\ttabbed\n`);
  const out = stop(h, d, 'Done.');
  assert.match(out.reason, /You added 1 sandbag this turn:\n\[todo\] web\/app\.tsx: \/\/ TODO: "quoted" \\ and tabbed\n/);
  hook(h, d, 'UserPromptSubmit', { prompt: 'next' });
  assert.equal(stop(h, d, 'Done.'), null);
});

test('guard: never traps the agent: garbage in, no repo, no baseline', () => {
  const h = dir();
  const r = spawnSync('sh', [fileURLToPath(new URL('../plugin/xqc', import.meta.url)), '--hook'], { cwd: h, input: 'not json', encoding: 'utf8', env: { ...env, HOME: h } });
  assert.deepEqual([r.status, r.stdout, r.stderr], [0, '', '']);
  assert.equal(stop(h, h, 'Done.'), null);
  assert.equal(stop(h, repo(), 'Done.'), null);
  assert.equal(stop(h, h, 'Done.', { session_id: '../../x' }), null);
});

test('guard: goes in through each agent\'s own plugin command, --no-guard leaves it out, --remove takes it out', () => {
  const h = dir();
  mkdirSync(join(h, '.claude/plugins'), { recursive: true });
  const d = repo();
  writeFileSync(calls, '');
  at(h, d, '--no-guard');
  assert.equal(readFileSync(calls, 'utf8'), '');
  const r = at(h, d);
  assert.match(r.stdout, /guarded {3}claude, codex/);
  assert.match(r.stdout, /type \/hooks in it, approve xqc/);
  assert.equal(readFileSync(calls, 'utf8'), ['claude plugin marketplace add fortunexbt/sandbag-free', 'claude plugin install xqc@sandbag-free', 'codex plugin marketplace add fortunexbt/sandbag-free', 'codex plugin add xqc@sandbag-free', ''].join('\n'));
  writeFileSync(calls, '');
  writeFileSync(join(h, '.claude/plugins/installed_plugins.json'), '{"plugins":{"xqc@sandbag-free":[]}}');
  at(h, d, '--remove');
  assert.equal(readFileSync(calls, 'utf8'), 'claude plugin uninstall xqc@sandbag-free\nclaude plugin marketplace remove sandbag-free\n');
});

/* --replies */

test('--replies: counts turns that ended asking, per model, once each, and no inner agents', () => {
  const h = dir();
  const p = join(h, '.claude/projects/x');
  mkdirSync(join(p, 's/subagents'), { recursive: true });
  mkdirSync(join(h, '.codex/sessions/2026'), { recursive: true });
  const say = (id, model, text, more = {}) => JSON.stringify({ isSidechain: false, message: { model, id, type: 'message', role: 'assistant', content: [{ type: 'text', text }], stop_reason: 'end_turn' }, type: 'assistant', timestamp: '2026-12-20T00:00:00Z', ...more });
  const a = Array.from({ length: 20 }, (_, i) => say(`m${i}`, 'claude-a', i < 5 ? 'Half done.\n\nWant me to do the rest?' : 'Done.'));
  writeFileSync(join(p, 's.jsonl'), [...a, a[0], say('side', 'claude-a', 'Should I go on?', { isSidechain: true }), say('few', 'claude-b', 'Should I?')].join('\n'));
  writeFileSync(join(p, 's/subagents/i.jsonl'), say('inner', 'claude-a', 'Shall I go on?'));
  writeFileSync(join(h, '.codex/sessions/2026/r.jsonl'), [JSON.stringify({ type: 'turn_context', payload: { model: 'gpt-x' } }),
    ...Array.from({ length: 20 }, (_, i) => JSON.stringify({ timestamp: '2026-12-20T00:00:00Z', type: 'event_msg', payload: { type: 'task_complete', turn_id: `t${i}`, last_agent_message: i ? 'Done.' : 'If you want, I can continue.' } }))].join('\n'));
  const out = at(h, h, '--replies').stdout;
  assert.match(out, /^\s+41 {2}replies that ended a turn$/m);
  assert.match(out, /^\s+7 {2}stopped to ask you for permission {2}17\.1%$/m);
  assert.match(out, /25\.0% {2}claude-a +5 of 20\n +5\.0% {2}gpt-x +1 of 20\n +1 {2}from models with under 20/);
  assert.match(at(dir(), h, '--replies').stdout, /no Claude Code or Codex transcripts/);
});

/* what ships */

test('this repo passes its own check', () => {
  const d = fileURLToPath(new URL('..', import.meta.url));
  assert.equal(run(d, '--list'), '');
});

test('site/demo.txt is the real output on the demo repo', () => {
  assert.equal(readFileSync(new URL('../site/demo.txt', import.meta.url), 'utf8'), runDemo());
});

test('site/show.txt and show-narrow.txt are the real show on the demo repo', () => {
  for (const [file, cols] of [['show.txt', 80], ['show-narrow.txt', 44]]) {
    const show = recordShow(cols);
    assert.equal(readFileSync(new URL(`../site/${file}`, import.meta.url), 'utf8'), show, file);
    for (const bit of ['SWARM IT HARD', 'MEGACOOK', 'BONK', 'VERDICT: BURNT TO A CRISP', 'every repo  claude codex gemini', 'guard       claude codex', 'ZERG IT', '\x1b]8889;bonk\x07']) assert.ok(show.includes(bit), `${file}: ${bit}`);
  }
});

test('site/runs/ is what xqc really says about the rules, the replies and a stopping agent', () => {
  for (const [name, make] of Object.entries(files)) {
    if (name.startsWith('runs/')) assert.equal(readFileSync(new URL(`../site/${name}`, import.meta.url), 'utf8'), make(), `${name} is stale: run npm run demo`);
  }
});

test('the prompt fits in every agent\'s link, and the wall\'s labels are the ones painted on the bags', () => {
  assert.ok(encodeURIComponent(readFileSync(new URL('../site/prompt.txt', import.meta.url), 'utf8')).length < 5000);
  const list = (file, re) => readFileSync(new URL(file, import.meta.url), 'utf8').match(re)[1].match(/'[^']+'/g);
  assert.deepEqual(list('../site/wall.js', /LABELS = \[([^\]]+)\]/), list('../art/labels.py', /^L=\[(.+)\]$/m));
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
