// Drives the real page in Chromium, WebKit (iPhone) and Firefox and checks what the page promises.
// node scripts/verify.mjs [--url https://…] [--og]
//   --url  verify a deployed copy instead of a local server
//   --og   also redraw site/og.png
import { chromium, webkit, firefox, devices } from 'playwright';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const args = process.argv.slice(2);
const remote = args.includes('--url') ? args[args.indexOf('--url') + 1] : null;
const EVIDENCE = new URL('../evidence/', import.meta.url);
mkdirSync(EVIDENCE, { recursive: true });
const shot = (name) => new URL(name, EVIDENCE).pathname;

const server = remote ? null : await serve(0);
const base = remote ?? `http://127.0.0.1:${server.address().port}/`;
const origin = new URL(base).origin;
const today = execFileSync('date', ['+%Y-%m-%d'], { encoding: 'utf8' }).trim();
const block = readFileSync(new URL('../site/sandbag-free.md', import.meta.url), 'utf8').replaceAll('{{DATE}}', today);
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: Boolean(ok), detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };

async function open(browser, contextOptions) {
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  const errors = [];
  const foreign = [];
  const fetched = [];
  // Paths relative to the site root, so a deploy under /sandbag-free/ reads the same as the local server.
  page.on('response', (r) => fetched.push(`${r.status()} /${new URL(r.url()).pathname.slice(new URL(base).pathname.length)}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => { const u = r.url(); if (/^https?:/.test(u) && new URL(u).origin !== origin) foreign.push(u); });
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  return { context, page, errors, foreign, fetched };
}

// Share of the canvas that is painted, and whether his hair (blonde) is on it.
const canvasInk = (page) => page.evaluate(() => {
  const c = document.getElementById('show');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let ink = 0;
  let blonde = 0;
  for (let i = 0; i < d.length; i += 4 * 7) {
    if (d[i + 3] > 0) ink++;
    if (d[i] > 190 && d[i + 1] > 160 && d[i + 2] < 150 && d[i + 3] > 0) blonde++;
  }
  return { ink: ink / (d.length / 28), blonde, w: c.width, h: c.height };
});

// Waits out the whole recording (its pauses, summed) so the check sees the last frame, not a red hit frame.
const length = (file) => [...readFileSync(new URL(`../site/${file}`, import.meta.url), 'utf8').matchAll(/\x1b\]8888;([\d.]+)\x07/g)].reduce((s, m) => s + Number(m[1]), 0);
const longest = Math.max(length('show.txt'), length('show-narrow.txt'));

async function watchShow(page) {
  await page.locator('#show').scrollIntoViewIfNeeded();
  await page.waitForTimeout(longest * 1000 + 2500);
  return canvasInk(page);
}

/* Chromium desktop: the full workout */
{
  const browser = await chromium.launch();
  const t = await open(browser, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'] });
  const { page } = t;
  await page.waitForTimeout(1300);

  const cmd = await page.locator('.cmd code').innerText();
  check('the command points at this copy of xqc', cmd === `curl -fsSL ${new URL('xqc', base).href} | sh`, cmd);
  await page.click('#btn-copy');
  check('Copy puts exactly that command on the clipboard', (await page.evaluate(() => navigator.clipboard.readText())) === cmd);

  const dir = mkdtempSync(join(tmpdir(), 'xqc-verify-'));
  const home = mkdtempSync(join(tmpdir(), 'xqc-verify-home-'));
  mkdirSync(join(home, '.claude'));
  cpSync(fileURLToPath(new URL('../test/fixtures/cooked', import.meta.url)), dir, { recursive: true });
  execFileSync('git', ['init', '-q'], { cwd: dir });
  // async: the server lives in this process, so a blocking exec would deadlock curl. A made-up HOME: the run
  // injects every repo through ~/.claude, and must never touch this machine's.
  const { stdout } = await promisify(execFile)('bash', ['-c', cmd], { cwd: dir, timeout: 30000, env: { ...process.env, HOME: home, CODEX_HOME: '', XDG_CONFIG_HOME: '' } });
  check('the displayed command really runs: 18 sandbags found in the demo repo', /^\s+18 {2}sandbags /m.test(stdout), stdout.match(/.*sandbags .*/)?.[0]);
  check('and it really injects the block, in the repo and in every repo (~/.claude)', readFileSync(join(dir, 'AGENTS.md'), 'utf8') === block
    && readFileSync(join(dir, 'CLAUDE.md'), 'utf8') === '@AGENTS.md\n' && readFileSync(join(home, '.claude', 'CLAUDE.md'), 'utf8') === block);

  for (const width of [768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`no horizontal overflow at ${width}px`, over <= 0, `${over}px`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  check('fonts loaded', await page.evaluate(() => ['Archivo SF', 'Martian SF', 'Marker SF'].every((f) => document.fonts.check(`16px "${f}"`))));
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot('desktop-fold.png') });
  const term = await page.evaluate(() => { const r = document.querySelector('.term').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight }; });
  check('1440x900: the terminal is on the first screen, beside the command', term.bottom <= term.vh, JSON.stringify(term));

  const ink = await watchShow(page);
  check('the show plays when scrolled into view, his face included', ink.ink > 0.15 && ink.blonde > 50, JSON.stringify(ink));
  check('the canvas has terminal proportions (80x22 cells of 1:2)', ink.w * 22 * 24 === ink.h * 80 * 12, `${ink.w}x${ink.h}`);
  await page.locator('.term').screenshot({ path: shot('terminal-end.png') });
  // A still of the first BONK, through the same replayer the page uses.
  await page.evaluate(async () => {
    const { play } = await import('./term.js');
    await play(document.getElementById('show'), await (await fetch('show.txt')).text(), { upto: 24, scale: 2 });
  });
  await page.locator('.term').screenshot({ path: shot('terminal-bonk.png') });
  check('the plain report is in the page for screen readers', /18 {2}sandbags /.test(await page.locator('#show-text').textContent()));

  await page.click('#btn-sound');
  await page.waitForTimeout(1500);
  check('Sound turns on, and the show replays with its sound effects loaded', await page.getAttribute('#btn-sound', 'aria-pressed') === 'true'
    && ['bonk', 'whoosh', 'slam', 'horn', 'pop'].every((n) => t.fetched.includes(`200 /sfx/${n}.mp3`))
    && await page.evaluate(() => new AudioContext().state !== undefined), t.fetched.filter((f) => f.includes('sfx')).join(' '));
  await page.click('#btn-sound');

  await page.locator('#pads').scrollIntoViewIfNeeded();
  await page.click('.pad >> nth=0');
  await page.click('.pad >> nth=4');
  await page.waitForTimeout(500);
  const board = await page.evaluate(() => {
    const c = document.getElementById('mini');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let blonde = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 190 && d[i + 1] > 160 && d[i + 2] < 150 && d[i + 3] > 0) blonde++;
    return { bubble: document.getElementById('bubble').textContent, tally: document.getElementById('tally').textContent, blonde };
  });
  check('the soundboard yells the line, counts it, and his face is drawn', board.bubble === 'SWARM IT HARD' && board.tally === 'rage prompts sent: 2. sandbags fixed: 0.' && board.blonde > 20, JSON.stringify(board));
  check('a line with no voice clip asks for no file that isn\'t there', !t.fetched.some((f) => f.startsWith('404')), t.fetched.filter((f) => f.startsWith('4')).join(' '));
  await page.locator('.board').screenshot({ path: shot('soundboard.png') });

  await page.click('#doc summary');
  await page.waitForTimeout(400);
  const doc = await page.locator('#block-view').innerText();
  check('Read the block shows the whole block, dated today', doc.includes(today) && (await page.locator('#block-view ol li').count()) >= 10 && doc.includes('The only lines'));
  await page.screenshot({ path: shot('desktop.png'), fullPage: true });

  if (args.includes('--og')) {
    const data = await page.evaluate(async () => {
      const { drawOg } = await import('./og.js');
      const face = await (await fetch('face.txt')).text();
      return (await drawOg(face, 'curl -fsSL https://fortunexbt.github.io/sandbag-free/xqc | sh')).toDataURL('image/png');
    });
    writeFileSync(new URL('../site/og.png', import.meta.url), Buffer.from(data.split(',')[1], 'base64'));
    console.log('wrote site/og.png');
  }

  check('chromium: no console errors', t.errors.length === 0, t.errors.join(' | '));
  check('chromium: no third-party requests', t.foreign.length === 0, t.foreign.join(' '));
  await t.context.close();

  const dark = await open(browser, { viewport: { width: 1440, height: 900 }, colorScheme: 'dark', deviceScaleFactor: 1 });
  await dark.page.waitForTimeout(1300);
  await dark.page.screenshot({ path: shot('desktop-dark-fold.png') });
  await watchShow(dark.page);
  await dark.page.screenshot({ path: shot('desktop-dark.png'), fullPage: true });
  check('dark scheme renders without errors', dark.errors.length === 0, dark.errors.join(' | '));
  await dark.context.close();

  const still = await open(browser, { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  check('reduced motion: ticker and headline are still', await still.page.evaluate(() =>
    getComputedStyle(document.querySelector('.ticker-track')).animationName === 'none' && getComputedStyle(document.querySelector('.headline > span')).animationName === 'none'));
  await still.page.locator('#show').scrollIntoViewIfNeeded();
  await still.page.waitForTimeout(700);
  const stillInk = await canvasInk(still.page);
  check('reduced motion: the show is the finished frame at once, no playback', stillInk.ink > 0.15 && stillInk.blonde > 50, JSON.stringify(stillInk));
  await still.page.click('#btn-replay');
  await still.page.waitForTimeout(250);
  const replayInk = await canvasInk(still.page);
  check('reduced motion: Replay still plays it from the start', replayInk.ink < stillInk.ink * 0.8, `${replayInk.ink.toFixed(3)} < ${stillInk.ink.toFixed(3)}`);
  await still.context.close();
  await browser.close();
}

/* WebKit on an iPhone */
{
  const browser = await webkit.launch();
  const t = await open(browser, { ...devices['iPhone 15'] });
  await t.page.waitForTimeout(1300);
  const overflow = await t.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check('webkit iPhone: no horizontal overflow', overflow <= 0, `${overflow}px`);
  const fold = await t.page.evaluate(() => {
    const r = document.querySelector('#btn-copy').getBoundingClientRect();
    return { copyBottom: Math.round(r.bottom), vh: innerHeight };
  });
  check('webkit iPhone: the command and Copy are on the first screen', fold.copyBottom <= fold.vh, JSON.stringify(fold));
  const ink = await watchShow(t.page);
  check('webkit iPhone: the show plays, in the 44-column recording', ink.ink > 0.15 && ink.blonde > 50 && ink.w * 39 * 24 === ink.h * 44 * 12 && t.fetched.includes('200 /show-narrow.txt'), JSON.stringify(ink));
  const glyph = await t.page.evaluate(() => { const c = document.getElementById('show'); return c.getBoundingClientRect().width / 44 * 24 * 0.74 / 12; });
  check('webkit iPhone: terminal text is readable (font 11px or more)', glyph >= 11, `${glyph.toFixed(1)}px`);
  // Checked before screenshots: Playwright's WebKit screenshot injects a <style> that the page CSP (correctly) refuses.
  check('webkit: no console errors', t.errors.length === 0, t.errors.join(' | '));
  check('webkit: no third-party requests', t.foreign.length === 0, t.foreign.join(' '));
  await t.page.evaluate(() => scrollTo(0, 0));
  await t.page.waitForTimeout(300);
  await t.page.screenshot({ path: shot('iphone-fold.png') });
  await t.page.screenshot({ path: shot('iphone.png'), fullPage: true });
  await browser.close();
}

/* Firefox */
{
  const browser = await firefox.launch();
  const t = await open(browser, { viewport: { width: 1280, height: 800 } });
  const ink = await watchShow(t.page);
  check('firefox: the show plays', ink.ink > 0.15 && ink.blonde > 50, JSON.stringify(ink));
  check('firefox: no console errors', t.errors.length === 0, t.errors.join(' | '));
  await browser.close();
}

server?.close();
const failed = results.filter((r) => !r.ok);
writeFileSync(new URL('results.json', EVIDENCE), JSON.stringify({ base, at: new Date().toISOString(), results }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} passed against ${base}`);
process.exit(failed.length ? 1 : 0);
