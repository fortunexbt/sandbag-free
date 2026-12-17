// Replays a recorded xqc show on a canvas: the real terminal bytes, recorded by scripts/demo.mjs with
// SANDBAG_RECORD=1, where every pause is written as \x1b]8888;SECONDS\x07 and every sound as \x1b]8889;NAME\x07.
// Handles exactly what xqc emits:
// SGR colours (16, 256, truecolor), cursor up/down/column, erase line/below, CR, LF, half blocks, emoji.

const PALETTE = { 31: '#FF5468', 32: '#4FE08A', 33: '#FFE347' };
const INK = '#E8EEFA';
const CUBE = [0, 95, 135, 175, 215, 255];

function c256(n) {
  if (n < 16) return [INK, '#000', PALETTE[31], PALETTE[32], PALETTE[33]][n] ?? INK;
  if (n >= 232) { const v = 8 + 10 * (n - 232); return `rgb(${v},${v},${v})`; }
  n -= 16;
  return `rgb(${CUBE[Math.floor(n / 36)]},${CUBE[Math.floor(n / 6) % 6]},${CUBE[n % 6]})`;
}

const wide = (cp) => cp >= 0x1f300;
const CW = 12; // canvas pixels per cell: terminal cells are twice as tall as wide
const CH = 24;

// [{ out, wait, sound }]: the text to write, then how long to hold it, or the sound to play.
export function parseShow(text) {
  const parts = [];
  const re = /\x1b\](8888|8889);([^\x07]*)\x07/g;
  let last = 0;
  for (let m; (m = re.exec(text)); last = re.lastIndex) {
    const out = text.slice(last, m.index);
    parts.push(m[1] === '8888' ? { out, wait: Number(m[2]) } : { out, wait: 0, sound: m[2] });
  }
  parts.push({ out: text.slice(last), wait: 0 });
  return parts;
}

export class Term {
  constructor(canvas, cols, rows, scale = 1) {
    Object.assign(this, { canvas, cols, rows, scale, x: 0, y: 0, style: {} });
    this.grid = Array.from({ length: rows }, () => this.blank());
    if (canvas) {
      canvas.width = cols * CW * scale;
      canvas.height = rows * CH * scale;
      this.ctx = canvas.getContext('2d');
    }
  }

  blank() { return Array.from({ length: this.cols }, () => ({ ch: ' ' })); }

  newline() {
    this.x = 0;
    if (++this.y >= this.rows) { this.grid.shift(); this.grid.push(this.blank()); this.y = this.rows - 1; }
  }

  sgr(params) {
    const p = params.length ? params.split(';').map(Number) : [0];
    for (let i = 0; i < p.length; i++) {
      const n = p[i];
      if (n === 0) this.style = {};
      else if (n === 1) this.style.bold = true;
      else if (n === 2) this.style.dim = true;
      else if (n === 22) this.style.bold = this.style.dim = false;
      else if (n >= 30 && n <= 37) this.style.fg = PALETTE[n] ?? INK;
      else if (n === 39) delete this.style.fg;
      else if (n === 49) delete this.style.bg;
      else if (n === 38 || n === 48) {
        const key = n === 38 ? 'fg' : 'bg';
        if (p[i + 1] === 2) { this.style[key] = `rgb(${p[i + 2]},${p[i + 3]},${p[i + 4]})`; i += 4; }
        else if (p[i + 1] === 5) { this.style[key] = c256(p[i + 2]); i += 2; }
      }
    }
  }

  write(s) {
    for (let i = 0; i < s.length; ) {
      if (s[i] === '\x1b' && s[i + 1] === '[') {
        const m = /^\x1b\[([?\d;]*)([A-Za-z])/.exec(s.slice(i, i + 40));
        if (!m) { i++; continue; }
        i += m[0].length;
        const n = Number(m[1]) || 1;
        if (m[2] === 'm') this.sgr(m[1]);
        else if (m[2] === 'A') this.y = Math.max(0, this.y - n);
        else if (m[2] === 'B') this.y = Math.min(this.rows - 1, this.y + n);
        else if (m[2] === 'G') this.x = Math.min(this.cols - 1, n - 1);
        else if (m[2] === 'K') for (let x = this.x; x < this.cols; x++) this.grid[this.y][x] = { ch: ' ' };
        else if (m[2] === 'J') { this.write('\x1b[K'); for (let y = this.y + 1; y < this.rows; y++) this.grid[y] = this.blank(); }
        continue;
      }
      if (s[i] === '\x1b') { const end = s.indexOf('\x07', i); i = end < 0 ? s.length : end + 1; continue; }
      const cp = s.codePointAt(i);
      const ch = String.fromCodePoint(cp);
      i += ch.length;
      if (ch === '\n') { this.newline(); continue; }
      if (ch === '\r') { this.x = 0; continue; }
      if (cp === 0xfe0f) continue;
      if (this.x >= this.cols) this.newline();
      this.grid[this.y][this.x++] = { ch, ...this.style };
      if (wide(cp) && this.x < this.cols) this.grid[this.y][this.x++] = { ch: '', ...this.style };
    }
  }

  draw() {
    const { ctx, canvas, cols, rows } = this;
    const cw = CW;
    const ch = CH;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textBaseline = 'middle';
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const c = this.grid[y][x];
        const top = y * ch;
        const left = x * cw;
        // +0.5px overlap so neighbouring pixels of the face never show a seam.
        if (c.bg) { ctx.fillStyle = c.bg; ctx.fillRect(left, top, cw + 0.5, ch + 0.5); }
        if (c.ch === '▀' || c.ch === '▄') {
          ctx.fillStyle = c.fg ?? INK;
          ctx.fillRect(left, c.ch === '▀' ? top : top + ch / 2, cw + 0.5, ch / 2 + 0.5);
        } else if (c.ch && c.ch !== ' ') {
          ctx.globalAlpha = c.dim ? 0.55 : 1;
          ctx.fillStyle = c.fg ?? INK;
          ctx.font = `${c.bold ? 700 : 400} ${Math.round(ch * 0.74)}px "Martian SF", ui-monospace, monospace`;
          ctx.fillText(c.ch, left, top + ch / 2 + 1);
          ctx.globalAlpha = 1;
        }
      }
    }
  }
}

// How many rows the whole show needs, so the canvas fits it exactly.
export function measure(text, cols = 80) {
  const term = new Term(null, cols, 200);
  for (const p of parseShow(text)) term.write(p.out);
  let last = 0;
  term.grid.forEach((row, y) => { if (row.some((c) => c.ch !== ' ')) last = y; });
  return last + 2;
}

// Plays the show; onSound(name) fires where the real run plays one. upto stops after that many parts and draws
// once, with no waiting (for stills and tests).
export async function play(canvas, text, { cols = 80, rows = measure(text, cols), scale = 1, speed = 1, upto = Infinity, signal, onSound } = {}) {
  await document.fonts?.load('700 16px "Martian SF"');
  const term = new Term(canvas, cols, rows, scale);
  const parts = parseShow(text);
  const still = Number.isFinite(upto);
  for (let i = 0; i < parts.length && i < upto; i++) {
    if (signal?.aborted) return term;
    term.write(parts[i].out);
    if (still) continue;
    term.draw();
    if (parts[i].sound) onSound?.(parts[i].sound);
    if (parts[i].wait) await new Promise((r) => setTimeout(r, (parts[i].wait * 1000) / speed));
  }
  term.draw();
  return term;
}
