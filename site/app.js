import { play } from './term.js';

const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/* ---------- the command ---------- */

// The HTML ships the production command; a copy served elsewhere points at itself.
const run = `curl -fsSL ${new URL('xqc', location.href).href} | sh`;
if (/^https?:$/.test(location.protocol)) {
  for (const el of document.querySelectorAll('[data-cmd]')) el.textContent = run + (el.dataset.cmd ? ` -s -- ${el.dataset.cmd}` : '');
}

let toastTimer = 0;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2800);
}

$('btn-copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(run);
    toast('Copied. Paste it in your repo and watch.');
  } catch {
    getSelection().selectAllChildren(document.querySelector('.cmd code'));
    toast('Couldn’t reach the clipboard. It’s selected: copy it yourself.');
  }
});

/* ---------- the ticker ---------- */

const bags = ['// TODO: handle partial refunds', 'it.skip(\'refunds a legacy order\')', 'raise NotImplementedError  # phase 2', '// @ts-ignore',
  '// for now, legacy orders just fail', '“would you like me to proceed?”', '“a solid first pass”', '// eslint-disable-next-line',
  '“just to be safe, a minimal version”', '@pytest.mark.skip(reason="flaky")'];
const items = bags.map((b) => `<span><b>BONK</b>${esc(b)}</span>`).join('');
$('ticker').innerHTML = items + items;

/* ---------- the show ---------- */

const canvas = $('show');
let show = '';
let running = null;

async function start() {
  if (!show) return;
  running?.abort();
  const ctl = new AbortController();
  running = ctl;
  // Reduced motion gets the last frame, no playback.
  await play(canvas, show, { signal: ctl.signal, upto: reduced.matches ? 1e9 : Infinity, scale: Math.min(2, devicePixelRatio || 1) });
}

const loaded = Promise.all([fetch('show.txt'), fetch('demo.txt')]).then(async ([s, d]) => {
  if (!s.ok || !d.ok) throw new Error('demo missing');
  show = await s.text();
  $('show-text').textContent = await d.text();
});

new IntersectionObserver((entries, obs) => {
  if (!entries.some((e) => e.isIntersecting)) return;
  obs.disconnect();
  loaded.then(start, () => {});
}, { threshold: 0.3 }).observe(canvas);

$('btn-replay').addEventListener('click', () => loaded.then(start, () => toast('The recording didn’t load. Run the real thing instead.')));

/* ---------- the block ---------- */

const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

function renderMd(md) {
  const out = [];
  let list = null;
  const close = () => { if (list) out.push(`</${list}>`); list = null; };
  const open = (tag) => { if (list !== tag) { close(); out.push(`<${tag}>`); list = tag; } };
  for (const line of md.split('\n')) {
    let m;
    if (!line.trim() || /^<!--.*-->$/.test(line.trim())) { close(); continue; }
    if ((m = /^## (.+)/.exec(line))) { close(); out.push(`<h3>${inline(m[1])}</h3>`); continue; }
    if ((m = /^\*\*([^*]+)\*\*$/.exec(line))) { close(); out.push(`<h4>${esc(m[1])}</h4>`); continue; }
    if ((m = /^(\d+)\. (.+)/.exec(line))) { open('ol'); out.push(`<li value="${m[1]}">${inline(m[2])}</li>`); continue; }
    if ((m = /^- (.+)/.exec(line))) { open('ul'); out.push(`<li>${inline(m[1])}</li>`); continue; }
    close();
    out.push(`<p>${inline(line)}</p>`);
  }
  close();
  return out.join('');
}

$('doc').addEventListener('toggle', async (e) => {
  if (!e.target.open || e.target.dataset.loaded) return;
  try {
    const res = await fetch('sandbag-free.md');
    if (!res.ok) throw new Error(String(res.status));
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    $('block-view').innerHTML = renderMd((await res.text()).replaceAll('{{DATE}}', today));
    e.target.dataset.loaded = '1';
  } catch {
    // the link to the file stays
  }
});
