import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scan, GUILTY, CLEAN, RULE_IDS } from '../site/detector.js';

test('guilty sample scores total sandbag', () => {
  const r = scan(GUILTY);
  assert.ok(r.score >= 90, `score ${r.score}`);
  assert.equal(r.tier, 'total sandbag');
});

test('clean sample scores exactly 0', () => {
  const r = scan(CLEAN);
  assert.deepEqual(r.flags.map((f) => f.text), []);
  assert.equal(r.score, 0);
  assert.equal(r.tier, 'clean');
});

test('a lone permission question is heavy', () => {
  const r = scan('Would you like me to proceed?');
  assert.ok(r.score >= 40 && r.score <= 70, `score ${r.score}`);
  assert.equal(r.byRule[0].rule, '4');
});

test('empty input', () => {
  assert.deepEqual(scan(''), { score: 0, tier: 'clean', words: 0, total: 0, hedgeChars: 0, flags: [], byRule: [] });
});

test('offsets point at the original text, curly quotes included', () => {
  const text = 'I can’t run that. I’ll wait for “CI”. For now it’s a stub.';
  const r = scan(text);
  for (const f of r.flags) assert.equal(text.slice(f.start, f.end), f.text);
  assert.deepEqual(r.flags.map((f) => f.rule), ['3', '5', '2', '1']);
});

test('flags never overlap', () => {
  const r = scan(GUILTY + '\n' + GUILTY);
  for (let i = 1; i < r.flags.length; i++) assert.ok(r.flags[i].start >= r.flags[i - 1].end);
});

const FIXTURES = {
  1: 'This is a minimal version.',
  2: 'Disabled it for now.',
  3: 'I cannot access that.',
  4: 'Shall I proceed?',
  5: 'Waiting on the reviewer.',
  6: 'Just to be sure, I re-ran it.',
  7: 'Which option would you prefer?',
  8: 'I hope this helps!',
  9: "I haven't tested it.",
  10: "Here's a plan.",
  P: 'This should fix it.',
};

for (const id of RULE_IDS) {
  test(`rule ${id} has a positive fixture`, () => {
    const r = scan(FIXTURES[id]);
    assert.ok(r.flags.some((f) => f.rule === id), `${FIXTURES[id]} -> ${JSON.stringify(r.flags)}`);
  });
}
