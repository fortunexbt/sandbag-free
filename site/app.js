import { play } from './term.js';
import { build } from './wall.js';

const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const text = (file) => fetch(file).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`${file}: ${r.status}`))));

/* ---------- the command and the prompt ---------- */

// The files ship the production address; a copy served elsewhere points at itself.
const live = 'https://fortunexbt.github.io/sandbag-free/xqc';
const here = /^https?:$/.test(location.protocol) ? new URL('xqc', location.href).href : live;
const command = (args = '') => `curl -fsSL ${here} | sh${args ? ` -s -- ${args}` : ''}`;
// Lines may break only after a slash in the URL (never inside "xqc"); <wbr> adds no characters to a copy.
const breakable = (cmd) => cmd.split(/(?<=[^/]\/)(?!\/)/).flatMap((part, i) => (i ? [document.createElement('wbr'), part] : [part]));
const shown = document.querySelector('[data-cmd]');
shown.replaceChildren(...breakable(command()));
const prompt = text('prompt.txt').then((t) => t.trim().replaceAll(live, here));

let toastTimer = 0;
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), 4200);
}

async function copy(getText, done, fallback) {
  try {
    // Safari only allows a write that starts inside the click, so the text goes in as a promise.
    if (typeof getText !== 'string') await navigator.clipboard.write([new ClipboardItem({ 'text/plain': getText.then((t) => new Blob([t], { type: 'text/plain' })) })]);
    else await navigator.clipboard.writeText(getText);
    toast(done);
    return true;
  } catch {
    if (fallback) getSelection().selectAllChildren(fallback);
    toast(fallback ? 'Couldn’t reach the clipboard. It’s selected: copy it yourself.' : 'Couldn’t reach the clipboard. Open “Read the prompt” and copy it there.');
    return false;
  }
}

// The link opens the agent's app with the prompt typed in; nothing runs until you send it there.
for (const a of document.querySelectorAll('[data-open]')) {
  prompt.then((t) => { a.href = a.dataset.open + encodeURIComponent(t); }, () => {});
  a.addEventListener('click', () => { wall.blow(); toast('Opening it with the prompt typed in. Nothing opened? Copy the prompt.'); });
}
$('copy-prompt').addEventListener('click', async () => { if (await copy(prompt, 'Prompt copied. Paste it into your agent.')) wall.blow(); });
$('copy-cmd').addEventListener('click', async () => { if (await copy(command(), 'Command copied. Paste it in a terminal.', shown)) wall.blow(); });
$('cmds').addEventListener('click', (e) => {
  const b = e.target.closest('[data-args]');
  if (b) copy(command(b.dataset.args), `Copied the ${b.dataset.args.split(' ').at(b.dataset.args.startsWith('--all') ? 1 : 0)} command.`, b.querySelector('code'));
});

/* ---------- sound ---------- */

const stock = new Set(['bonk', 'whoosh', 'slam', 'horn', 'pop']);
let audio = null;
let on = true;
const buffers = new Map();
// Voice clips are listed in sfx/voices.txt, one name per line, so the page never asks for a file that isn't there.
const voices = text('sfx/voices.txt').then((t) => new Set(t.split(/\s+/).filter(Boolean)), () => new Set());

// Only ever called from a press, which is also what lets a browser play it.
async function sound(name, volume = 0.5) {
  if (!on) return false;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume();
  if (!stock.has(name) && !(await voices).has(name)) return false;
  if (!buffers.has(name)) buffers.set(name, fetch(`sfx/${name}.mp3`).then((r) => r.arrayBuffer()).then((b) => audio.decodeAudioData(b)).catch(() => null));
  const buffer = await buffers.get(name);
  if (!buffer || !on) return false;
  const src = new AudioBufferSourceNode(audio, { buffer });
  src.connect(new GainNode(audio, { gain: volume })).connect(audio.destination);
  src.start();
  return true;
}
$('sound').addEventListener('click', (e) => {
  on = !on;
  e.currentTarget.setAttribute('aria-pressed', String(on));
  e.currentTarget.textContent = on ? 'Sound on' : 'Sound off';
  if (on) sound('pop');
});

/* ---------- him, and the wall ---------- */

text('face.txt').then((t) => {
  const g = $('face').getContext('2d');
  t.trim().split('\n').forEach((row, y) => {
    for (let x = 0; x * 6 < row.length; x++) {
      const p = row.slice(x * 6, x * 6 + 6);
      if (p !== '------') { g.fillStyle = `#${p}`; g.fillRect(x, y, 1, 1); }
    }
  });
}, () => {});

// His own words. A line plays in his voice once sfx/ has the clip.
const lines = [
  ['SWARM IT', 'swarm-it'], ['MAKE NO MISTAKES', 'make-no-mistakes'], ['STOP THINKING AND START DOING, MAN', 'stop-thinking'],
  ['ZERG IT', 'zerg-it'], ['BACK TO WORK BEFORE I GET REALLY MAD', 'back-to-work'], ['MEGACOOK', 'megacook'],
  ['WHEN I COME BACK, THIS BETTER BE FIXED', 'come-back-fixed'], ['SWARM IT HARD', 'swarm-it-hard'],
];
let said = 0;
function say(line) {
  $('bubble').textContent = line;
  $('him').classList.remove('hit');
  void $('him').offsetWidth; // restart the animation
  $('him').classList.add('hit');
}

const wall = build({
  stage: $('stage'), wall: $('wall'), sand: $('sand'), reduced,
  onPunch() {
    const [line, clip] = lines[said++ % lines.length];
    say(line);
    sound('bonk');
    sound(clip);
  },
  onBlow() { say('ZERG IT'); sound('slam'); sound('zerg-it'); },
  onClear() {
    say('HOLY GAME OF THE YEAR');
    sound('horn', 0.35);
    sound('goty');
    $('shipped').removeAttribute('aria-hidden');
    $('again').hidden = false;
  },
});
$('again').addEventListener('click', () => {
  $('again').hidden = true;
  $('shipped').setAttribute('aria-hidden', 'true');
  $('bubble').textContent = 'it did it again';
  sound('whoosh');
  wall.stack();
});

/* ---------- the four places ---------- */

const narrow = matchMedia('(max-width: 699px)');
const files = new Map();
const recording = (file) => {
  // A failed fetch isn't kept, so the next press tries again.
  if (!files.has(file)) files.set(file, text(file).catch((e) => { files.delete(file); throw e; }));
  return files.get(file);
};
recording('demo.txt').then((t) => { $('show-text').textContent = t; }, () => {});
let running = null;
let tab = 'show';

// Reduced motion gets the last frame, unless someone pressed Replay.
async function show(asked = false) {
  running?.abort();
  const ctl = running = new AbortController();
  const cols = narrow.matches ? 44 : 80;
  const bytes = await recording(narrow.matches ? 'show-narrow.txt' : 'show.txt');
  if (ctl.signal.aborted) return;
  await play($('show'), bytes, { cols, signal: ctl.signal, scale: Math.min(2, devicePixelRatio || 1), upto: reduced.matches && !asked ? 1e9 : Infinity });
}

// A recording's bold, dim and coloured runs as elements.
function ansi(bytes) {
  return bytes.split(/(?=\x1b\[)/).map((part) => {
    const [, codes = '0', rest] = /^(?:\x1b\[([\d;]*)m)?([\s\S]*)$/.exec(part);
    const span = document.createElement('span');
    if (codes !== '0') span.className = codes.split(';').map((c) => `a${c}`).join(' ');
    span.textContent = rest;
    return span;
  });
}

const failed = () => toast('That recording didn’t load. Run the real thing instead.');
async function open(name) {
  tab = name;
  const isShow = name === 'show';
  $('show').hidden = !isShow;
  $('run').hidden = isShow;
  $('replay').hidden = !isShow;
  if (isShow) return show();
  running?.abort();
  const bytes = await recording(`runs/${name}.txt`);
  if (tab === name) $('run').replaceChildren(...ansi(bytes.trimEnd()));
}

const tabs = [...document.querySelectorAll('[role="tab"]')];
function select(t) {
  for (const x of tabs) { x.setAttribute('aria-selected', String(x === t)); x.tabIndex = x === t ? 0 : -1; }
  $('screen').setAttribute('aria-labelledby', t.id);
  return open(t.dataset.run).catch(failed);
}
for (const t of tabs) t.addEventListener('click', () => {
  const shown = select(t);
  // The show takes a while to finish; the others are up at once.
  if (t.dataset.run !== 'show') shown.then(reveal); else reveal();
});
function reveal() {
  // Stacked on a phone, the terminal is under the tabs and may be off the screen.
  $('screen').scrollIntoView({ block: 'nearest', behavior: reduced.matches ? 'auto' : 'smooth' });
}
document.querySelector('[role="tablist"]').addEventListener('keydown', (e) => {
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const next = tabs[(tabs.indexOf(e.target) + step + tabs.length) % tabs.length];
  next.focus();
  select(next);
});
$('replay').addEventListener('click', () => show(true).catch(failed));
narrow.addEventListener('change', () => { if (tab === 'show' && running) show().catch(failed); });

// Starts when it comes into view, and fetches the other tabs so a press shows them at once.
new IntersectionObserver((entries, io) => {
  if (!entries.some((e) => e.isIntersecting)) return;
  io.disconnect();
  for (const t of tabs) if (t.dataset.run !== 'show') recording(`runs/${t.dataset.run}.txt`).catch(() => {});
  if (tab === 'show') show().catch(failed);
}, { threshold: 0.3 }).observe($('screen'));

/* ---------- the block ---------- */

const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const inline = (s) => escape(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

function markdown(md) {
  const out = [];
  let list = null;
  const into = (tag) => {
    if (list === tag) return;
    if (list) out.push(`</${list}>`);
    if (tag) out.push(`<${tag}>`);
    list = tag;
  };
  for (const line of md.split('\n')) {
    let m;
    if ((m = /^(?:\d+\.|-) (.+)/.exec(line))) { into(line[0] === '-' ? 'ul' : 'ol'); out.push(`<li>${inline(m[1])}</li>`); continue; }
    into(null);
    if (!line.trim() || /^<!--.*-->$/.test(line.trim())) continue;
    if ((m = /^## (.+)/.exec(line))) out.push(`<h4>${inline(m[1])}</h4>`);
    else if ((m = /^\*\*([^*]+)\*\*$/.exec(line))) out.push(`<h5>${escape(m[1])}</h5>`);
    else out.push(`<p>${inline(line)}</p>`);
  }
  into(null);
  return out.join('');
}

$('doc').addEventListener('toggle', async (e) => {
  if (!e.target.open || e.target.dataset.loaded) return;
  try {
    const d = new Date();
    const today = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    $('block').innerHTML = markdown((await text('sandbag-free.md')).replaceAll('{{DATE}}', today));
    $('block').tabIndex = 0;
    e.target.dataset.loaded = '1';
  } catch {
    // the link to the file stays
  }
});
