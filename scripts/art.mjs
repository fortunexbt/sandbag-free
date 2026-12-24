// Draws the pictures that come from the page itself: site/og.png, site/icon.png and the plugin's icon.
//   node scripts/art.mjs
// The sandbags in site/bags are rendered by art/bag.py.
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const root = new URL('..', import.meta.url).pathname;
const server = await serve();
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();

const page = await browser.newPage({ viewport: { width: 1240, height: 651 }, reducedMotion: 'reduce', bypassCSP: true });
await page.goto(url, { waitUntil: 'networkidle' });
await page.addStyleTag({ content: `
  .top, .act, .shipped { display: none !important; }
  .hero { min-height: 651px !important; --w: 290px !important; --him: 200px !important; }
  h1 { margin-top: 40px !important; font-size: 142px !important; }
  .bubble { bottom: 34% !important; }` });
await page.evaluate(() => { document.getElementById('bubble').textContent = 'BACK TO WORK'; dispatchEvent(new Event('resize')); });
await page.waitForTimeout(400);
await page.screenshot({ path: `${root}site/og.png`, clip: { x: 0, y: 0, width: 1240, height: 651 } });

for (const [size, file] of [[128, 'site/icon.png'], [512, 'plugin/.claude-plugin/icon.png']]) {
  const icon = await browser.newPage({ viewport: { width: size, height: size } });
  await icon.goto(`${url}face.txt`);
  await icon.evaluate(async (px) => {
    const rows = (await (await fetch('face.txt')).text()).trim().split('\n');
    const c = document.createElement('canvas');
    c.width = c.height = px;
    const g = c.getContext('2d');
    g.fillStyle = '#00B140';
    g.fillRect(0, 0, px, px);
    const s = px / 36;
    rows.forEach((row, y) => { for (let x = 0; x * 6 < row.length; x++) { const p = row.slice(x * 6, x * 6 + 6); if (p !== '------') { g.fillStyle = `#${p}`; g.fillRect(Math.floor((x + 1) * s), Math.floor(y * s), Math.ceil(s), Math.ceil(s)); } } });
    document.body.replaceChildren(c);
    document.body.style.margin = '0';
    c.style.display = 'block';
  }, size);
  await icon.screenshot({ path: root + file });
}
await browser.close();
server.close();
