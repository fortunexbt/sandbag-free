// Drives the real page in Chromium, WebKit (iPhone) and Firefox and checks what the page promises.
// node scripts/verify.mjs [--url https://…] [--og]
//   --url  verify a deployed copy instead of a local server
//   --og   also redraw site/og.png from the guilty sample
import { chromium, webkit, firefox, devices } from 'playwright';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './serve.mjs';

const args = process.argv.slice(2);
const remote = args.includes('--url') ? args[args.indexOf('--url') + 1] : null;
const EVIDENCE = new URL('../evidence/', import.meta.url);
mkdirSync(EVIDENCE, { recursive: true });

const server = remote ? null : await serve(0);
const base = remote ?? `http://127.0.0.1:${server.address().port}/`;
const origin = new URL(base).origin;
const today = execFileSync('date', ['+%Y-%m-%d'], { encoding: 'utf8' }).trim();
const block = readFileSync(new URL('../site/sandbag-free.md', import.meta.url), 'utf8').replaceAll('{{DATE}}', today);
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: Boolean(ok), detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };

async function open(browser, contextOptions, label) {
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  const errors = [];
  const foreign = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => { const u = r.url(); if (/^https?:/.test(u) && new URL(u).origin !== origin) foreign.push(u); });
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1300);
  return { context, page, errors, foreign, label };
}

const stampText = (page) => page.locator('#stamp').innerText();
const score = async (page) => Number((await page.locator('#stamp-score').innerText()).replace('%', ''));

/* Chromium desktop: the full workout */
{
  const browser = await chromium.launch();
  const t = await open(browser, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'] }, 'chromium');
  const { page } = t;

  check('guilty sample loads and scores ≥ 90', (await score(page)) >= 90, await stampText(page));
  check('red strings drawn for every mark', await page.evaluate(() => document.querySelectorAll('#strings path').length === document.querySelectorAll('#reply-marks mark').length && document.querySelectorAll('#strings path').length > 10),
    String(await page.locator('#strings path').count()));
  check('every charge card has a rule link that resolves', await page.evaluate(() => [...document.querySelectorAll('.charge a')].every((a) => document.querySelector(a.getAttribute('href')))));
  for (const width of [768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`no horizontal overflow at ${width}px`, over <= 0, `${over}px`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(200);
  check('fonts loaded', await page.evaluate(() => ['Archivo SF', 'Martian SF', 'Marker SF'].every((f) => document.fonts.check(`16px "${f}"`))));
  await page.screenshot({ path: new URL('desktop.png', EVIDENCE).pathname, fullPage: true });
  await page.screenshot({ path: new URL('desktop-fold.png', EVIDENCE).pathname });
  await page.locator('#board').screenshot({ path: new URL('board.png', EVIDENCE).pathname });

  await page.click('#btn-clean');
  check('clean sample stamps clean', /clean/i.test(await stampText(page)) && (await score(page)) === 0, await stampText(page));

  const long = Array.from({ length: 200 }, (_, i) => `Line ${i}: for now I stubbed it, would you like me to proceed? ${'x'.repeat(i % 37)}`).join('\n');
  await page.fill('#reply', long);
  const [ta, mk] = await page.evaluate(() => [document.querySelector('#reply').getBoundingClientRect().height, document.querySelector('#reply-marks').scrollHeight]);
  check('highlight layer stays aligned on a 2,000-word paste', Math.abs(ta - mk) <= 2, `textarea ${ta}px, marks ${mk}px`);
  const lastMark = await page.evaluate(() => {
    const ta = document.querySelector('#reply');
    const marks = [...document.querySelectorAll('#reply-marks mark')];
    const m = marks.at(-1).getBoundingClientRect();
    return { markBottom: m.bottom - ta.getBoundingClientRect().top, taHeight: ta.getBoundingClientRect().height };
  });
  check('last mark sits inside the textarea', lastMark.markBottom < lastMark.taHeight, JSON.stringify(lastMark));

  await page.click('#btn-guilty');
  await page.click('#btn-copy-block');
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  check('Copy the block puts the exact dated block on the clipboard', clip === block);

  await page.check('input[value="CLAUDE.md"]');
  const cmd = await page.locator('#install-cmd').innerText();
  check('picker rewrites the install command', cmd.endsWith('| sh -s -- CLAUDE.md'), cmd);
  const dir = mkdtempSync(join(tmpdir(), 'sandbag-verify-'));
  // async: the server lives in this process, so a blocking exec would deadlock curl
  await promisify(execFile)('bash', ['-c', cmd], { cwd: dir, timeout: 20000 });
  check('the displayed command really installs', readFileSync(join(dir, 'CLAUDE.md'), 'utf8') === block, dir);

  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#btn-card')]);
  const png = readFileSync(await download.path());
  check('card downloads as a 1200×630 PNG', png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630, `${png.length} bytes`);
  writeFileSync(new URL('card.png', EVIDENCE), png);

  await page.goto('about:blank');
  await page.goto(`${base}#beat=73`, { waitUntil: 'networkidle' });
  check('#beat link shows the challenge on an empty sheet', (await page.locator('#challenge').isVisible()) && (await page.inputValue('#reply')) === '');

  if (args.includes('--og')) {
    const data = await page.evaluate(async () => {
      const { scan, GUILTY } = await import('./detector.js');
      const { drawCard } = await import('./card.js');
      return (await drawCard(scan(GUILTY), 'fortunexbt.github.io/sandbag-free')).toDataURL('image/png');
    });
    writeFileSync(new URL('../site/og.png', import.meta.url), Buffer.from(data.split(',')[1], 'base64'));
    console.log('wrote site/og.png');
  }

  check('chromium: no console errors', t.errors.length === 0, t.errors.join(' | '));
  check('chromium: no third-party requests', t.foreign.length === 0, t.foreign.join(' '));
  await t.context.close();

  const dark = await open(browser, { viewport: { width: 1440, height: 900 }, colorScheme: 'dark', deviceScaleFactor: 1 }, 'dark');
  await dark.page.screenshot({ path: new URL('desktop-dark.png', EVIDENCE).pathname, fullPage: true });
  check('dark scheme renders without errors', dark.errors.length === 0, dark.errors.join(' | '));
  await dark.context.close();

  const still = await open(browser, { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }, 'reduced');
  check('reduced motion: ticker and headline are still', await still.page.evaluate(() =>
    getComputedStyle(document.querySelector('.ticker-track')).animationName === 'none' && getComputedStyle(document.querySelector('.headline > span')).animationName === 'none'));
  await still.context.close();
  await browser.close();
}

/* WebKit on an iPhone */
{
  const browser = await webkit.launch();
  const t = await open(browser, { ...devices['iPhone 15'] }, 'webkit');
  check('webkit iPhone: scores the guilty sample', (await score(t.page)) >= 90);
  const overflow = await t.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check('webkit iPhone: no horizontal overflow', overflow <= 0, `${overflow}px`);
  const [ta, mk] = await t.page.evaluate(() => [document.querySelector('#reply').getBoundingClientRect().height, document.querySelector('#reply-marks').scrollHeight]);
  check('webkit iPhone: highlight layer aligned', Math.abs(ta - mk) <= 2, `textarea ${ta}px, marks ${mk}px`);
  // Checked before screenshots: Playwright's WebKit screenshot injects a <style> that the page CSP (correctly) refuses.
  check('webkit: no console errors', t.errors.length === 0, t.errors.join(' | '));
  await t.page.screenshot({ path: new URL('iphone.png', EVIDENCE).pathname, fullPage: true });
  await t.page.screenshot({ path: new URL('iphone-fold.png', EVIDENCE).pathname });
  check('webkit: no third-party requests', t.foreign.length === 0, t.foreign.join(' '));
  await browser.close();
}

/* Firefox smoke */
{
  const browser = await firefox.launch();
  const t = await open(browser, { viewport: { width: 1280, height: 800 } }, 'firefox');
  check('firefox: scores the guilty sample', (await score(t.page)) >= 90);
  check('firefox: no console errors', t.errors.length === 0, t.errors.join(' | '));
  await browser.close();
}

server?.close();
const failed = results.filter((r) => !r.ok);
writeFileSync(new URL('results.json', EVIDENCE), JSON.stringify({ base, at: new Date().toISOString(), results }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} passed against ${base}`);
process.exit(failed.length ? 1 : 0);
