// Drives the real page in Chromium, WebKit (iPhone) and Firefox at once and checks what the page promises.
// node scripts/verify.mjs [--url https://…]
//   --url  verify a deployed copy instead of a local server
import { chromium, webkit, firefox, devices } from 'playwright';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';
import { stubAgents } from './demo.mjs';

const args = process.argv.slice(2);
const remote = args.includes('--url') ? args[args.indexOf('--url') + 1] : null;
const EVIDENCE = new URL('../evidence/', import.meta.url);
mkdirSync(EVIDENCE, { recursive: true });
const shot = (name) => new URL(name, EVIDENCE).pathname;
const source = (file) => readFileSync(new URL(`../site/${file}`, import.meta.url), 'utf8');

const server = remote ? null : await serve(0);
const base = remote ?? `http://127.0.0.1:${server.address().port}/`;
const origin = new URL(base).origin;
const here = new URL('xqc', base).href;
const today = execFileSync('date', ['+%Y-%m-%d'], { encoding: 'utf8' }).trim();
const block = source('sandbag-free.md').replaceAll('{{DATE}}', today);
const prompt = source('prompt.txt').trim().replaceAll('https://fortunexbt.github.io/sandbag-free/xqc', here);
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

// Share of the terminal that is painted, and whether his hair (blonde) is on it.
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
const length = (file) => [...source(file).matchAll(/\x1b\]8888;([\d.]+)\x07/g)].reduce((s, m) => s + Number(m[1]), 0);
async function watchShow(page, file) {
  await page.locator('#screen').scrollIntoViewIfNeeded();
  await page.waitForTimeout(length(file) * 1000 + 2500);
  return canvasInk(page);
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const bubble = (page) => page.locator('#bubble').textContent();
const standing = (page) => page.locator('.bag:not(.gone)').count();
// Nothing overlaps what you came to press: the middle of each control is that control.
const covered = (page) => page.evaluate(() => [...document.querySelectorAll('.act a, .act button')].filter((el) => {
  el.scrollIntoView({ block: 'center' });
  const r = el.getClientRects()[0];
  return !el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
}).map((el) => el.textContent));

/* The page's own command, run for real in a demo repo */
async function theCommand() {
  const dir = mkdtempSync(join(tmpdir(), 'xqc-verify-'));
  const home = mkdtempSync(join(tmpdir(), 'xqc-verify-home-'));
  mkdirSync(join(home, '.claude'));
  cpSync(fileURLToPath(new URL('../test/fixtures/cooked', import.meta.url)), dir, { recursive: true });
  execFileSync('git', ['init', '-q'], { cwd: dir });
  // async: the server lives in this process, so a blocking exec would deadlock curl. A made-up HOME and stub
  // agents: the run writes ~/.claude and installs the plugin, and must never touch this machine's.
  const { stdout } = await promisify(execFile)('bash', ['-c', `curl -fsSL ${here} | sh`], { cwd: dir, timeout: 30000,
    env: { ...process.env, PATH: `${stubAgents()}:${process.env.PATH}`, HOME: home, CODEX_HOME: '', CLAUDE_CONFIG_DIR: '', XDG_CONFIG_HOME: '', XDG_CACHE_HOME: '' } });
  check('the command really runs: 21 sandbags found in the demo repo', /^\s+21 {2}sandbags /m.test(stdout), stdout.match(/.*sandbags .*/)?.[0].trim());
  check('and it really puts the block in, for the repo and for every repo (~/.claude)', readFileSync(join(dir, 'AGENTS.md'), 'utf8') === block
    && readFileSync(join(dir, 'CLAUDE.md'), 'utf8') === '@AGENTS.md\n' && readFileSync(join(home, '.claude', 'CLAUDE.md'), 'utf8') === block);
}

/* Chromium desktop: everything you can press */
async function desktop(browser) {
  const t = await open(browser, { viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const { page } = t;
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await page.waitForTimeout(2200);
  await page.screenshot({ path: shot('desktop-fold.png') });

  check('1440x900: every button and the whole wall are on the first screen', await page.evaluate(() =>
    document.querySelector('.act').getBoundingClientRect().top > 0 && document.getElementById('hero').getBoundingClientRect().bottom <= innerHeight + 1));
  check('nothing covers the buttons', (await covered(page)).length === 0, (await covered(page)).join(', '));
  await page.evaluate(() => scrollTo(0, 0));

  const links = await page.locator('[data-open]').evaluateAll((as) => as.map((a) => a.href));
  const starts = ['claude://code/new?q=', 'codex://new?prompt=', 'cursor://anysphere.cursor-deeplink/prompt?text='];
  check('Claude Code, Codex and Cursor each open with the whole prompt typed in', links.length === 3
    && links.every((l, i) => l.startsWith(starts[i]) && decodeURIComponent(l.slice(starts[i].length)) === prompt && l.length < 5000), links.map((l) => l.length).join(' '));

  const up = await standing(page);
  await page.locator('.bag[aria-label*="ask first"]').click();
  check('a punched sandbag leaves the wall and he yells', await standing(page) === up - 1 && await bubble(page) === 'SWARM IT', `${up} up`);
  await page.waitForTimeout(80);
  await page.screenshot({ path: shot('desktop-punch.png') });
  await page.locator('.bag:not(.gone)').first().press('Enter');
  check('the keyboard punches too, and focus moves to the next one', await standing(page) === up - 2 && await page.evaluate(() => document.activeElement.matches('.bag:not(.gone)')));
  await page.waitForTimeout(300);
  check('punching plays the bonk, and asks for no voice clip that isn’t there', t.fetched.includes('200 /sfx/bonk.mp3') && !t.fetched.some((f) => f.startsWith('4')), t.fetched.filter((f) => f.startsWith('4')).join(' '));

  await page.click('#copy-prompt');
  await page.waitForTimeout(250);
  check('Copy the prompt puts the whole prompt on the clipboard', await clipboard() === prompt);
  await page.screenshot({ path: shot('desktop-blow.png') });
  check('and the wall comes down', await standing(page) === 0 && await bubble(page) === 'HOLY GAME OF THE YEAR');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: shot('desktop-shipped.png') });
  await page.click('#again');
  check('Start a new session stacks it again', await standing(page) === up);

  const cmd = await page.locator('.cmd code').innerText();
  await page.click('#copy-cmd');
  await page.waitForTimeout(150);
  check('the command points at this copy of xqc, and Copy copies exactly it', cmd === `curl -fsSL ${here} | sh` && await clipboard() === cmd, cmd);
  for (const b of await page.locator('#cmds [data-args]').all()) {
    const a = await b.getAttribute('data-args');
    await b.click();
    await page.waitForTimeout(80);
    check(`pressing ${a} copies the full command`, await clipboard() === `curl -fsSL ${here} | sh -s -- ${a}`);
  }

  await page.click('#sound');
  check('Sound off says so', await page.getAttribute('#sound', 'aria-pressed') === 'false' && await page.locator('#sound').innerText() === 'Sound off');

  for (const [tab, file, says] of [['rules', 'runs/rules.txt', 'When in doubt, stop'], ['replies', 'runs/replies.txt', 'who sandbags you the most'], ['guard', 'runs/guard.txt', 'You stopped to ask']]) {
    await page.click(`#t-${tab}`);
    await page.waitForFunction((t) => document.getElementById('run').textContent.includes(t), says, { timeout: 8000 }).catch(() => {});
    const shown = await page.locator('#run').textContent();
    check(`the ${tab} tab shows its recording, word for word`, shown === source(file).trimEnd().replace(/\x1b\[[\d;]*m/g, '') && shown.includes(says) && !(await page.locator('#show').isVisible()));
  }
  await page.locator('#t-guard').press('ArrowDown');
  check('arrow keys move between tabs', await page.getAttribute('#t-code', 'aria-selected') === 'true' && await page.locator('#show').isVisible() && await page.getAttribute('#screen', 'aria-labelledby') === 't-code');
  check('the plain report is in the page for screen readers', /21 {2}sandbags /.test(await page.locator('#show-text').textContent()));

  await page.click('#doc summary');
  await page.waitForFunction(() => document.querySelector('#block ol li'), null, { timeout: 8000 }).catch(() => {});
  const doc = await page.locator('#block').innerText();
  check('Read the whole block shows it, dated today', doc.includes(today) && (await page.locator('#block ol li').count()) >= 10 && doc.includes('The only lines'));
  check('fonts loaded', await page.evaluate(() => ['Archivo SF', 'Martian SF'].every((f) => document.fonts.check(`16px "${f}"`))));
  check('chromium: no console errors', t.errors.length === 0, t.errors.join(' | '));
  check('chromium: no third-party requests', t.foreign.length === 0, t.foreign.join(' '));
  await t.context.close();
}

async function show(browser) {
  const t = await open(browser, { viewport: { width: 1440, height: 900 } });
  const ink = await watchShow(t.page, 'show.txt');
  check('the show plays when scrolled into view, his face included', ink.ink > 0.15 && ink.blonde > 50, JSON.stringify(ink));
  check('the terminal has its real proportions (80x23 cells of 1:2)', ink.w * 23 * 24 === ink.h * 80 * 12, `${ink.w}x${ink.h}`);
  await t.page.locator('.where').screenshot({ path: shot('terminal-end.png') });
  await t.context.close();
}

async function sizes(browser) {
  const t = await open(browser, { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const { page } = t;
  for (const [width, height] of [[360, 640], [768, 1024], [1024, 768], [1240, 720], [1920, 1080], [2560, 1080]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    const over = await overflow(page);
    const wall = await page.evaluate(() => { const rs = [...document.querySelectorAll('.bag')].map((b) => b.getBoundingClientRect()); return Math.min(...rs.map((r) => r.left)) <= 0 && Math.max(...rs.map((r) => r.right)) >= innerWidth; });
    const under = await covered(page);
    check(`${width}x${height}: no sideways scroll, the wall reaches both edges, nothing covers the buttons`, over <= 0 && wall && !under.length, `${over}px ${under.join(', ')}`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(150);
  await page.evaluate(() => scrollTo(0, 0));
  await page.locator('.bag[aria-label*="to proceed"]').click();
  check('reduced motion: a punched sandbag is just gone', await page.locator('.bag[aria-label*="to proceed"]').count() === 0
    && await page.evaluate(() => document.getAnimations().length === 0));
  await page.locator('#screen').scrollIntoViewIfNeeded();
  await page.waitForTimeout(700);
  const still = await canvasInk(page);
  check('reduced motion: the show is the finished frame at once', still.ink > 0.15 && still.blonde > 50, JSON.stringify(still));
  await page.click('#replay');
  await page.waitForTimeout(250);
  const replay = await canvasInk(page);
  check('reduced motion: Replay still plays it from the start', replay.ink < still.ink * 0.8, `${replay.ink.toFixed(3)} < ${still.ink.toFixed(3)}`);

  // WCAG AA on what is really painted behind each piece of text (solid colours only on this page).
  const weak = await page.evaluate(() => {
    const rgb = (c) => c.match(/[\d.]+/g).map(Number);
    const lum = ([r, g, b]) => [r, g, b].map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const behind = (el) => { for (; el; el = el.parentElement) { const c = rgb(getComputedStyle(el).backgroundColor); if (c[3] !== 0) return c; } return [255, 255, 255]; };
    return [...document.querySelectorAll('h1, h2, h3, p:not(.shipped), a, button:not(.bag), code, summary, .tabs span, .tabs b, figcaption, #run span')].filter((el) => el.checkVisibility()).map((el) => {
      const s = getComputedStyle(el);
      const [a, b] = [lum(rgb(s.color)), lum(behind(el))].sort((x, y) => y - x);
      const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && s.fontWeight >= 700);
      return { t: el.textContent.trim().slice(0, 30), r: (a + 0.05) / (b + 0.05), min: large ? 3 : 4.5 };
    }).filter((x) => x.r < x.min).map((x) => `${x.t}: ${x.r.toFixed(2)}`);
  });
  check('text contrast is WCAG AA everywhere', weak.length === 0, weak.join(' | '));
  await page.screenshot({ path: shot('desktop.png'), fullPage: true });
  check('sizes: no console errors', t.errors.length === 0, t.errors.join(' | '));
  await t.context.close();
}

/* WebKit on an iPhone */
async function phone(browser) {
  const t = await open(browser, { ...devices['iPhone 15'] });
  const { page } = t;
  await page.waitForTimeout(2200);
  const over = await overflow(page);
  check('webkit iPhone: no sideways scroll', over <= 0, `${over}px`);
  const fold = await page.evaluate(() => ({ pitch: Math.round(document.querySelector('.lede').getBoundingClientRect().bottom), wall: Math.round(document.getElementById('stage').getBoundingClientRect().bottom), vh: innerHeight }));
  check('webkit iPhone: the whole wall is on the first screen, with the pitch under it', fold.wall < fold.pitch && fold.pitch < fold.vh, JSON.stringify(fold));
  const small = await page.evaluate(() => [...document.querySelectorAll('button:not([hidden]), .btn, summary')].filter((b) => b.checkVisibility()).map((b) => [b.textContent.trim().slice(0, 20), Math.round(b.getBoundingClientRect().height)]).filter(([, h]) => h < 44));
  check('webkit iPhone: every button is at least 44px tall', small.length === 0, JSON.stringify(small));
  const up = await standing(page);
  await page.locator('.bag[aria-label*="to proceed"]').tap();
  check('webkit iPhone: a tap punches one out', await standing(page) === up - 1 && await bubble(page) === 'SWARM IT', `${up} up`);
  const ink = await watchShow(page, 'show-narrow.txt');
  check('webkit iPhone: the show plays, in the 44-column recording', ink.ink > 0.15 && ink.blonde > 50 && ink.w * 40 * 24 === ink.h * 44 * 12 && t.fetched.includes('200 /show-narrow.txt'), JSON.stringify(ink));
  const glyph = await page.evaluate(() => document.getElementById('show').getBoundingClientRect().width / 44 * 24 * 0.74 / 12);
  check('webkit iPhone: terminal text is readable (font 11px or more)', glyph >= 11, `${glyph.toFixed(1)}px`);
  await page.locator('#t-guard').scrollIntoViewIfNeeded();
  await page.locator('#t-guard').tap();
  await page.waitForTimeout(1200);
  const seen = await page.evaluate(() => { const r = document.getElementById('screen').getBoundingClientRect(); return Math.min(r.bottom, innerHeight) - Math.max(r.top, 0); });
  check('webkit iPhone: pressing a tab brings its terminal into view', seen > 300, `${Math.round(seen)}px`);
  // Checked before screenshots: Playwright's WebKit screenshot injects a <style> that the page CSP (correctly) refuses.
  check('webkit: no console errors', t.errors.length === 0, t.errors.join(' | '));
  check('webkit: no third-party requests', t.foreign.length === 0, t.foreign.join(' '));
  await page.screenshot({ path: shot('iphone.png'), fullPage: true });
  await page.reload();
  await page.waitForTimeout(2200);
  await page.screenshot({ path: shot('iphone-fold.png') });
  await t.context.close();
}

/* Firefox */
async function fox(browser) {
  const t = await open(browser, { viewport: { width: 1280, height: 800 } });
  await t.page.waitForTimeout(1500);
  const up = await standing(t.page);
  await t.page.locator('.bag[aria-label*="ask first"]').click();
  check('firefox: a click punches one out', await standing(t.page) === up - 1);
  const ink = await watchShow(t.page, 'show.txt');
  check('firefox: the show plays', ink.ink > 0.15 && ink.blonde > 50, JSON.stringify(ink));
  check('firefox: no console errors', t.errors.length === 0, t.errors.join(' | '));
  await t.context.close();
}

const browsers = await Promise.all([chromium.launch(), webkit.launch(), firefox.launch()]);
const runs = { theCommand, desktop: () => desktop(browsers[0]), show: () => show(browsers[0]), sizes: () => sizes(browsers[0]), phone: () => phone(browsers[1]), fox: () => fox(browsers[2]) };
// A run that throws is a failed check, and the others still finish.
await Promise.all(Object.entries(runs).map(([name, run]) => run().catch((e) => check(`${name} finished`, false, e.message))));
await Promise.all(browsers.map((b) => b.close()));
server?.close();
const failed = results.filter((r) => !r.ok);
writeFileSync(new URL('results.json', EVIDENCE), JSON.stringify({ base, at: new Date().toISOString(), results }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} passed against ${base}`);
process.exit(failed.length ? 1 : 0);
