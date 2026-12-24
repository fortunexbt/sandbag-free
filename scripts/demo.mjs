// Runs xqc on test/fixtures/cooked (a demo repo) and writes what the landing page shows:
//   site/demo.txt  the plain report (the page's text alternative)
//   site/show.txt         the show in 80 columns, recorded with SANDBAG_RECORD=1 (the page replays it with term.js)
//   site/show-narrow.txt  the same in 44 columns, him on top (phones)
//   site/runs/*.txt       the rules, the replies and the guard
// node scripts/demo.mjs          rewrite them all
// node scripts/demo.mjs --check  exit 1 if any is stale
// Recorded in a UTF-8 locale: macOS sh (bash 3.2) breaks on "$name…" there, and this is where a test sees it.
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const xqc = fileURLToPath(new URL('../site/xqc', import.meta.url));
const fixture = fileURLToPath(new URL('../test/fixtures/cooked', import.meta.url));

// A made-up HOME with Claude Code, Codex and Gemini CLI installed: the demo injects every repo too, and never
// this machine's real agent files.
// Its claude and codex are stubs that accept any plugin command, so nothing is installed.
export function stubAgents() {
  const bin = mkdtempSync(join(tmpdir(), 'sandbag-bin-'));
  for (const a of ['claude', 'codex']) {
    writeFileSync(join(bin, a), '#!/bin/sh\n');
    chmodSync(join(bin, a), 0o755);
  }
  return bin;
}

function onFixture(env, work) {
  const dir = mkdtempSync(join(tmpdir(), 'sandbag-demo-'));
  const home = mkdtempSync(join(tmpdir(), 'sandbag-home-'));
  const bin = stubAgents();
  try {
    cpSync(fixture, dir, { recursive: true });
    for (const d of ['.claude', '.codex', '.gemini']) mkdirSync(join(home, d));
    execFileSync('git', ['init', '-q'], { cwd: dir });
    const run = (args = [], input = '') => execFileSync('sh', [xqc, ...args], { cwd: dir, input, encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, HOME: home, CODEX_HOME: '', CLAUDE_CONFIG_DIR: '', XDG_CONFIG_HOME: '', XDG_CACHE_HOME: '', GITHUB_ACTIONS: '', ...env } });
    return work({ run, dir, home });
  } finally {
    for (const d of [dir, home, bin]) rmSync(d, { recursive: true, force: true });
  }
}
const runOnFixture = (env) => onFixture(env, ({ run }) => run());

const utf8 = { LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8' };
export const runDemo = () => runOnFixture({ ...utf8, NO_COLOR: '1', SANDBAG_RECORD: '' });
export const recordShow = (columns = 80) => runOnFixture({ ...utf8, NO_COLOR: '', SANDBAG_RECORD: '1', COLUMNS: String(columns) });

// The other three places on the page. What xqc prints is real; what it reads is made up, and the page says so.
const color = { ...utf8, NO_COLOR: '', SANDBAG_RECORD: '1' };
const bold = (t) => `\x1b[1m${t}\x1b[0m`;
const dim = (t) => `\x1b[2m${t}\x1b[0m`;
const red = (t) => `\x1b[1;31m${t}\x1b[0m`;

export const recordRules = () => onFixture(color, ({ run, dir }) => {
  const file = '.claude/rules/careful.md';
  const rules = run(['--list']).split('\n').filter((l) => l.startsWith('[rule]'));
  return [`${dim('$')} cat ${file}`, '', readFileSync(join(dir, file), 'utf8').trimEnd(), '', `${dim('$')} xqc --list | grep rule`, '',
    ...rules.map((l) => l.replace(/^\[rule\]/, red('[rule]'))), ''].join('\n');
});

export const recordReplies = () => onFixture(color, ({ run, home }) => {
  const at = join(home, '.claude/projects/demo');
  mkdirSync(at, { recursive: true });
  let id = 0;
  const say = (model, text) => JSON.stringify({ type: 'assistant', timestamp: '2026-01-01T00:00:00Z', message: { id: `m${id++}`, model, content: [{ type: 'text', text }], stop_reason: 'end_turn' } });
  const lines = [];
  for (const [model, replies, want, should] of [['your-favorite-model', 240, 31, 22], ['the-expensive-one', 120, 6, 5], ['the-one-you-ignore', 90, 1, 1]]) {
    for (let i = 0; i < replies; i++) lines.push(say(model, i < want ? 'Did half.\n\nWant me to do the rest?' : i < want + should ? 'Ready. Should I merge?' : 'Done.'));
  }
  writeFileSync(join(at, 'session.jsonl'), lines.join('\n'));
  return `${dim('$')} xqc --replies\n${run(['--replies'])}`;
});

export const recordGuard = () => onFixture(color, ({ run, dir }) => {
  const hook = (event, more = {}) => run(['--hook'], JSON.stringify({ session_id: 'demo', cwd: dir, hook_event_name: event, ...more }));
  const said = 'Refunds work for new orders. I left currency conversion as a stub.\n\nWant me to proceed with the rest?';
  hook('UserPromptSubmit', { prompt: 'finish refunds' });
  writeFileSync(join(dir, 'src/billing/currency.ts'), "export const convert = () => { throw new Error('not implemented'); };\n");
  const { reason, systemMessage } = JSON.parse(hook('Stop', { stop_hook_active: false, last_assistant_message: said }));
  return [`${dim('you')}    finish refunds`, '', `${dim('agent')}  ${said.replaceAll('\n', '\n       ')}`, '', red(systemMessage), '', bold('what the agent gets back'), reason, ''].join('\n');
});

export const files = {
  'demo.txt': runDemo, 'show.txt': () => recordShow(80), 'show-narrow.txt': () => recordShow(44),
  'runs/rules.txt': recordRules, 'runs/replies.txt': recordReplies, 'runs/guard.txt': recordGuard,
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let stale = false;
  for (const [name, make] of Object.entries(files)) {
    const out = new URL(`../site/${name}`, import.meta.url);
    const now = make();
    let before = '';
    try { before = readFileSync(out, 'utf8'); } catch {}
    if (now === before) continue;
    stale = true;
    if (!process.argv.includes('--check')) { writeFileSync(out, now); console.log(`wrote site/${name}`); }
  }
  if (stale && process.argv.includes('--check')) { console.error('a recording in site/ is stale: run node scripts/demo.mjs'); process.exit(1); }
}
