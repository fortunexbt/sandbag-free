import { scan, GUILTY, CLEAN, PATTERN_COUNT } from './detector.js';
import { drawCard } from './card.js';

const $ = (id) => document.getElementById(id);
const reply = $('reply');
const marksEl = $('reply-marks');
const board = $('board');
const svg = $('strings');
const chargesEl = $('charges');
const stamp = $('stamp');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

let result = scan('');
let lastScore = null;
let blockText = '';
let announceTimer = 0;
let stringsFrame = 0;

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ruleTag = (rule) => (rule === 'P' ? 'no proof' : `r${rule}`);
const ruleAnchor = (rule) => (rule === 'P' ? 'rP' : `r${rule}`);
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const target = () => document.querySelector('input[name=target]:checked').value;
const siteLabel = () => (location.host + location.pathname).replace(/index\.html$/, '').replace(/\/$/, '');

/* ---------- the checker ---------- */

function render() {
  const text = reply.value;
  const t0 = performance.now();
  result = scan(text);
  const ms = performance.now() - t0;

  let html = '';
  let i = 0;
  for (const f of result.flags) {
    html += `${esc(text.slice(i, f.start))}<mark data-rule="${f.rule}" data-tag="${ruleTag(f.rule)}">${esc(text.slice(f.start, f.end))}</mark>`;
    i = f.end;
  }
  // The trailing newline keeps the backdrop as tall as the textarea when the text ends in a blank line.
  marksEl.innerHTML = `${html}${esc(text.slice(i))}\n`;
  autosize();
  renderVerdict(ms, !text.trim());
  renderCharges(!text.trim());
  queueStrings();
}

function autosize() {
  reply.style.height = 'auto';
  reply.style.height = `${reply.scrollHeight}px`;
}

function renderVerdict(ms, empty) {
  const r = result;
  $('stamp-score').textContent = empty ? '—' : `${r.score}%`;
  $('stamp-word').textContent = empty ? 'no evidence' : r.score ? r.tier : 'clean';
  stamp.dataset.tier = empty ? 'empty' : r.score ? 'guilty' : 'clean';
  if (lastScore !== null && lastScore !== r.score && !reduced.matches) {
    stamp.classList.remove('thunk');
    void stamp.offsetWidth;
    stamp.classList.add('thunk');
  }
  lastScore = r.score;

  $('sheet-meta').textContent = `${r.words} words`;
  $('charge-count').textContent = r.flags.length ? `${r.flags.length} flags` : '';
  $('hud-score').textContent = empty ? '–' : r.score;
  $('hud-flags').textContent = r.flags.length;
  $('hud-words').textContent = r.words;
  $('hud-tokens').textContent = `≈${Math.round(r.hedgeChars / 4)}`;
  $('hud-ms').textContent = ms < 10 ? ms.toFixed(1) : Math.round(ms);

  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    $('verdict').textContent = empty ? '' : `${r.score}% sandbag, ${r.tier}. ${r.flags.length} flags in ${r.words} words.`;
  }, 700);
}

function renderCharges(empty) {
  if (!result.byRule.length) {
    const msg = empty ? 'Nothing on the sheet yet. Paste a reply.' : 'No charges. Either it ships, or it hides it well.';
    chargesEl.innerHTML = `<li class="charge none"><span class="pin" aria-hidden="true"></span><p>${msg}</p></li>`;
    return;
  }
  chargesEl.innerHTML = result.byRule.map((g) => {
    const shown = g.phrases.slice(0, 5).map((p) => `<li>“${esc(p)}”</li>`).join('');
    const more = g.phrases.length > 5 ? `<li>+${g.phrases.length - 5} more</li>` : '';
    const label = g.rule === 'P' ? 'P' : `R${g.rule}`;
    const link = g.rule === 'P' ? 'the proof rule' : `rule ${g.rule}`;
    return `<li class="charge" data-rule="${g.rule}">
      <span class="pin" aria-hidden="true"></span>
      <p class="charge-head"><b>${label}</b><span>${esc(g.title)}</span><i aria-label="${g.count} times">×${g.count}</i></p>
      <ul class="phrases">${shown}${more}</ul>
      <a href="#${ruleAnchor(g.rule)}">${link} in the block</a>
    </li>`;
  }).join('');
}

/* red string from every marked phrase to its charge card */
function queueStrings() {
  cancelAnimationFrame(stringsFrame);
  stringsFrame = requestAnimationFrame(drawStrings);
}

function drawStrings() {
  if (getComputedStyle(svg).display === 'none') return svg.replaceChildren();
  const b = board.getBoundingClientRect();
  svg.setAttribute('viewBox', `0 0 ${b.width.toFixed(1)} ${b.height.toFixed(1)}`);
  const pins = new Map();
  for (const card of chargesEl.querySelectorAll('.charge[data-rule]')) {
    const p = card.querySelector('.pin').getBoundingClientRect();
    pins.set(card.dataset.rule, [p.left + p.width / 2 - b.left, p.top + p.height / 2 - b.top]);
  }
  const f = (n) => n.toFixed(1);
  let out = '';
  let n = 0;
  for (const m of marksEl.querySelectorAll('mark')) {
    const to = pins.get(m.dataset.rule);
    const r = m.getClientRects()[0];
    if (!to || !r) continue;
    if (++n > 80) break;
    const x1 = r.left - b.left;
    const y1 = r.top - b.top + 1;
    const [x2, y2] = to;
    const sag = Math.min(110, Math.abs(x2 - x1) * 0.16 + 26);
    const rule = m.dataset.rule;
    out += `<path data-rule="${rule}" d="M${f(x1)} ${f(y1)}C${f(x1 + (x2 - x1) * 0.3)} ${f(y1 + sag)} ${f(x1 + (x2 - x1) * 0.72)} ${f(y2 + sag)} ${f(x2)} ${f(y2)}"/><circle data-rule="${rule}" cx="${f(x1)}" cy="${f(y1)}" r="3.4"/>`;
  }
  svg.innerHTML = out;
}

function setHot(rule) {
  svg.classList.toggle('has-hot', Boolean(rule));
  for (const el of svg.querySelectorAll('[data-rule]')) el.classList.toggle('hot', el.dataset.rule === rule);
  for (const el of marksEl.querySelectorAll('mark')) el.classList.toggle('hot', el.dataset.rule === rule);
}

chargesEl.addEventListener('pointerover', (e) => setHot(e.target.closest('.charge[data-rule]')?.dataset.rule ?? null));
chargesEl.addEventListener('pointerleave', () => setHot(null));
chargesEl.addEventListener('focusin', (e) => setHot(e.target.closest('.charge[data-rule]')?.dataset.rule ?? null));
chargesEl.addEventListener('focusout', () => setHot(null));

reply.addEventListener('input', render);
new ResizeObserver(queueStrings).observe(board);

function load(text) {
  reply.value = text;
  render();
}
$('btn-guilty').addEventListener('click', () => load(GUILTY));
$('btn-clean').addEventListener('click', () => load(CLEAN));
$('btn-clear').addEventListener('click', () => { load(''); reply.focus(); });

/* ---------- share ---------- */

function shareUrl() {
  const url = new URL(location.href);
  url.hash = `beat=${result.score}`;
  return url.href;
}

function shareText() {
  return result.score
    ? `my agent scored ${result.score}% sandbag on its last reply. check yours`
    : 'my agent’s last reply came back clean. check yours';
}

async function cardBlob() {
  const canvas = await drawCard(result, siteLabel());
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

$('btn-share').addEventListener('click', async () => {
  if (!reply.value.trim()) return toast('Paste a reply first. There’s nothing to score yet.');
  const url = shareUrl();
  const text = shareText();
  try {
    const blob = await cardBlob();
    const file = blob && new File([blob], 'sandbag-score.png', { type: 'image/png' });
    if (file && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'sandbag-free', text: `${text}: ${url}` });
      return;
    }
    if (navigator.share) {
      await navigator.share({ title: 'sandbag-free', text, url });
      return;
    }
  } catch (err) {
    if (err?.name === 'AbortError') return;
  }
  copy(`${text}: ${url}`, 'Copied the score and link. Paste it anywhere.');
});

$('btn-card').addEventListener('click', async () => {
  const blob = await cardBlob();
  if (!blob) return toast('Couldn’t draw the card in this browser.');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'sandbag-score.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Saved the card as sandbag-score.png.');
});

/* ---------- the block ---------- */

function inline(s) {
  return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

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
    if ((m = /^(\d+)\. (.+)/.exec(line))) { open('ol'); out.push(`<li id="r${m[1]}" value="${m[1]}">${inline(m[2])}</li>`); continue; }
    if ((m = /^- (.+)/.exec(line))) { open('ul'); out.push(`<li${/^Prove it works/.test(m[1]) ? ' id="rP"' : ''}>${inline(m[1])}</li>`); continue; }
    close();
    out.push(`<p>${inline(line)}</p>`);
  }
  close();
  return out.join('');
}

function renderTicker(md) {
  const rules = [...md.matchAll(/^(\d+)\. (.+)$/gm)].map(([, n, t]) => `<span><b>R${n}</b>${esc(t)}</span>`).join('');
  $('ticker').innerHTML = rules + rules;
}

async function loadBlock() {
  try {
    const res = await fetch('sandbag-free.md');
    if (!res.ok) throw new Error(String(res.status));
    blockText = (await res.text()).replaceAll('{{DATE}}', today());
  } catch {
    return;
  }
  $('block-view').innerHTML = renderMd(blockText);
  $('doc-meta').textContent = `rev ${today()}   ${blockText.trimEnd().split('\n').length} lines`;
  $('btn-download').href = URL.createObjectURL(new Blob([blockText], { type: 'text/markdown' }));
  renderTicker(blockText);
  if (/^#r(\d+|P)$/.test(location.hash)) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

function updateCommand() {
  const t = target();
  const src = new URL('install.sh', location.href).href;
  $('install-cmd').textContent = `curl -fsSL ${src} | sh${t === 'AGENTS.md' ? '' : ` -s -- ${t}`}`;
  $('remove-cmd').textContent = `curl -fsSL ${src} | sh -s -- --remove ${t}`;
}

document.querySelectorAll('input[name=target]').forEach((el) => el.addEventListener('change', updateCommand));
$('btn-copy-cmd').addEventListener('click', () => copy($('install-cmd').textContent, `Copied. Run it in your repo’s root to install into ${target()}.`));
$('btn-copy-block').addEventListener('click', () => {
  if (!blockText) return toast('The block didn’t load. Use the download link instead.');
  copy(blockText, `Copied the block. Paste it at the top of ${target()}.`);
});

/* ---------- small things ---------- */

let toastTimer = 0;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2800);
}

async function copy(text, ok) {
  try {
    await navigator.clipboard.writeText(text);
    toast(ok);
  } catch {
    toast('Couldn’t reach the clipboard. Select the text and copy it yourself.');
  }
}

let scrollFrame = 0;
addEventListener('scroll', () => {
  cancelAnimationFrame(scrollFrame);
  scrollFrame = requestAnimationFrame(() => {
    const max = document.documentElement.scrollHeight - innerHeight;
    $('hud-y').textContent = max > 0 ? Math.round((scrollY / max) * 100) : 0;
  });
}, { passive: true });

/* ---------- start ---------- */

$('spec-patterns').textContent = PATTERN_COUNT;
$('fine-patterns').textContent = PATTERN_COUNT;

const beat = /^#beat=(\d{1,3})$/.exec(location.hash);
if (beat) {
  const n = Math.min(100, Number(beat[1]));
  const ch = $('challenge');
  ch.textContent = n
    ? `Someone’s agent scored ${n}% sandbag. Lower is better. Paste yours and beat it.`
    : 'Someone’s agent came back clean. Paste yours and see if it holds up.';
  ch.hidden = false;
  load('');
} else {
  load(GUILTY);
}

if (/^https?:$/.test(location.protocol)) {
  $('install-row').hidden = false;
  updateCommand();
}
loadBlock();
document.fonts.ready.then(() => { autosize(); queueStrings(); });
