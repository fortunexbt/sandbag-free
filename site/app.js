import { play } from './term.js';

const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/* ---------- the command ---------- */

// The HTML ships the production command; a copy served elsewhere points at itself.
const run = `curl -fsSL ${new URL('xqc', location.href).href} | sh`;
const undo = `${run} -s -- --remove`;
// Lines may break only after a slash in the URL (never inside "xqc"); <wbr> adds no characters to a copy.
const breakable = (cmd) => cmd.split(/(?<=[^/]\/)(?!\/)/).flatMap((part, i) => (i ? [document.createElement('wbr'), part] : [part]));
for (const el of document.querySelectorAll('[data-cmd]')) {
  const cmd = /^https?:$/.test(location.protocol) ? run + (el.dataset.cmd ? ` -s -- ${el.dataset.cmd}` : '') : el.textContent;
  el.replaceChildren(...breakable(cmd));
}

let toastTimer = 0;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2800);
}

async function copy(text, done, fallback) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    getSelection().selectAllChildren(fallback);
    toast('Couldn’t reach the clipboard. It’s selected: copy it yourself.');
  }
}

$('btn-copy').addEventListener('click', () => copy(run, 'Copied. Paste it in a terminal, inside a git repo.', document.querySelector('.cmd code')));
$('btn-undo').addEventListener('click', () => copy(undo, 'Copied the undo.', document.querySelector('.undo code')));

// On a phone the command is no use here: send it to the machine with the repo.
if (navigator.share && matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) {
  $('btn-share').hidden = false;
  $('btn-share').addEventListener('click', async () => {
    try {
      await navigator.share({ title: 'xqc', text: run, url: location.href });
    } catch (e) {
      if (e.name !== 'AbortError') copy(run, 'Couldn’t open sharing. Copied it instead.', document.querySelector('.cmd code'));
    }
  });
}

/* ---------- the ticker: him, then the clanker ---------- */

const ticker = [
  ['xqc', 'swarm it'], ['clanker', '// TODO: handle partial refunds'], ['xqc', 'make no mistakes'], ['clanker', '“would you like me to proceed?”'],
  ['xqc', 'stop thinking and start doing, man'], ['clanker', 'it.skip(\'refunds a legacy order\')'], ['chat', 'MAX SWARM IT'],
  ['xqc', 'back to work before I get really mad'], ['clanker', 'raise NotImplementedError  # phase 2'], ['xqc', 'megacook'],
  ['clanker', '“here’s a minimal version, just to be safe”'], ['chat', 'FASTER'], ['xqc', 'when I come back, this better be fixed'],
  ['clanker', '// @ts-ignore'], ['xqc', 'zerg it'], ['clanker', '// for now, legacy orders just fail'],
];
const items = ticker.map(([who, said]) => `<span><b class="${who}">${who}</b>${esc(said)}</span>`).join('');
$('ticker').innerHTML = items + items;

/* ---------- sound ---------- */

const stock = new Set(['bonk', 'whoosh', 'slam', 'horn', 'pop']);
let audio = null;
const buffers = new Map();
// Voice clips are listed in sfx/voices.txt, one name per line, so the page never asks for a file that isn't there.
const voices = fetch('sfx/voices.txt').then((r) => (r.ok ? r.text() : '')).then((t) => new Set(t.split(/\s+/).filter(Boolean)), () => new Set());

function ear() {
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume();
  return audio;
}

function load(name) {
  if (!buffers.has(name)) {
    buffers.set(name, fetch(`sfx/${name}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
      .then((b) => audio.decodeAudioData(b)).catch(() => null));
  }
  return buffers.get(name);
}

async function has(name) {
  return stock.has(name) || (await voices).has(name);
}

async function sound(name) {
  if (!audio || !(await has(name))) return false;
  const buf = await load(name);
  if (!buf) return false;
  const src = audio.createBufferSource();
  src.buffer = buf;
  src.connect(audio.destination);
  src.start();
  return true;
}

/* ---------- the show ---------- */

const canvas = $('show');
const narrow = matchMedia('(max-width: 699px)');
const shows = new Map();
fetch('demo.txt').then((r) => (r.ok ? r.text() : '')).then((t) => { $('show-text').textContent = t; }, () => {});
let running = null;
let done = false;
let soundOn = false;

function recording() {
  const file = narrow.matches ? 'show-narrow.txt' : 'show.txt';
  if (!shows.has(file)) shows.set(file, fetch(file).then((r) => (r.ok ? r.text() : Promise.reject(new Error('demo missing')))));
  return shows.get(file).then((show) => ({ show, cols: narrow.matches ? 44 : 80 }));
}

// Reduced motion gets the last frame, unless someone pressed Replay or Sound.
async function start(asked = false) {
  running?.abort();
  const ctl = new AbortController();
  running = ctl;
  done = false;
  const { show, cols } = await recording();
  if (ctl.signal.aborted) return;
  await play(canvas, show, {
    cols, signal: ctl.signal, scale: Math.min(2, devicePixelRatio || 1),
    upto: reduced.matches && !asked ? 1e9 : Infinity,
    onSound: (name) => { if (soundOn) sound(name); },
  });
  if (running === ctl) { running = null; done = !ctl.signal.aborted; }
}

const failed = () => toast('The recording didn’t load. Run the real thing instead.');

// Plays when it comes into view, and again each time it comes back after finishing.
let first = true;
new IntersectionObserver((entries) => {
  if (!entries.some((e) => e.isIntersecting)) return;
  if (first || (done && !running)) { first = false; start().catch(failed); }
}, { threshold: 0.15 }).observe(canvas);

narrow.addEventListener('change', () => { if (!first) start().catch(failed); });
$('btn-replay').addEventListener('click', () => start(true).catch(failed));
$('btn-sound').addEventListener('click', (e) => {
  soundOn = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', String(soundOn));
  if (!soundOn) return;
  ear();
  for (const n of stock) load(n);
  start(true).catch(failed);
});

/* ---------- the soundboard ---------- */

const faceText = fetch('face.txt').then((r) => (r.ok ? r.text() : ''));
faceText.then((t) => {
  const rows = t.trim().split('\n');
  if (rows.length < 2) return;
  const mini = $('mini');
  const g = mini.getContext('2d');
  const img = g.createImageData(mini.width, mini.height);
  rows.forEach((row, y) => {
    for (let x = 0; x * 6 < row.length && x < mini.width; x++) {
      const p = row.slice(x * 6, x * 6 + 6);
      if (p === '------') continue;
      const i = (y * mini.width + x) * 4;
      img.data.set([parseInt(p.slice(0, 2), 16), parseInt(p.slice(2, 4), 16), parseInt(p.slice(4, 6), 16), 255], i);
    }
  });
  g.putImageData(img, 0, 0);
}, () => {});

// No clip of his voice for a line yet: a stock hit stands in.
const standIn = { 'swarm-it': 'whoosh', 'zerg-it': 'slam', megacook: 'horn', 'make-no-mistakes': 'bonk', 'swarm-it-hard': 'bonk', goty: 'horn', 'stop-thinking': 'slam', 'back-to-work': 'slam' };
let yelled = 0;
const face = document.querySelector('.board-face');

$('pads').addEventListener('click', async (e) => {
  const pad = e.target.closest('.pad');
  if (!pad) return;
  ear();
  yelled++;
  $('bubble').textContent = pad.textContent;
  $('tally').textContent = `rage prompts sent: ${yelled}. sandbags fixed: 0.`;
  face.classList.remove('hit');
  void face.offsetWidth; // restart the animation
  face.classList.add('hit');
  if (!(await sound(pad.dataset.say))) sound(standIn[pad.dataset.say] ?? 'bonk');
});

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

