// The share card: 1200×630, drawn from a scan result. Deterministic, so og.png is reproducible.
const DISPLAY = '"Archivo SF", system-ui, sans-serif';
const MONO = '"Martian SF", ui-monospace, monospace';
const HAND = '"Marker SF", cursive';
const W = 1200;
const H = 630;
const RED = '#F0002C';
const PEN = '#1A2CF0';

function font(g, weight, size, family, stretch = 'normal') {
  g.font = `${weight} ${size}px ${family}`;
  if ('fontStretch' in g) g.fontStretch = stretch;
}

function paper(g) {
  g.fillStyle = '#EDF1F5';
  g.fillRect(0, 0, W, H);
  for (const [step, color] of [[8, '#DCE4EC'], [40, '#C2D0DE']]) {
    g.fillStyle = color;
    for (let x = 0; x < W; x += step) g.fillRect(x, 0, 1, H);
    for (let y = 0; y < H; y += step) g.fillRect(0, y, W, 1);
  }
  g.fillStyle = '#000';
  for (let y = 0; y < H; y += 8) g.fillRect(0, y, y % 40 ? 6 : 14, 1);
  g.fillRect(22, 0, 1, H);
}

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wrap(g, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width > maxWidth && line) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function stampCanvas(big, small, color) {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 330;
  const g = c.getContext('2d');
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = 9;
  g.strokeRect(14, 14, 612, 302);
  g.lineWidth = 3;
  g.strokeRect(30, 30, 580, 270);
  g.textAlign = 'center';
  let size = 168;
  font(g, 900, size, DISPLAY, 'expanded');
  while (g.measureText(big).width > 540 && size > 60) font(g, 900, (size -= 6), DISPLAY, 'expanded');
  g.fillText(big, 320, 205);
  font(g, 900, 34, DISPLAY, 'expanded');
  g.fillText(small.toUpperCase(), 320, 268);
  // ink wear
  const rand = rng(7);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 1400; i++) {
    g.globalAlpha = 0.25 + rand() * 0.6;
    g.beginPath();
    g.arc(rand() * 640, rand() * 330, 0.6 + rand() * 2.2, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

function indexCard(g, x, y, w, h, tilt, head, title, body) {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.shadowColor = 'rgba(0, 20, 70, .35)';
  g.shadowBlur = 14;
  g.shadowOffsetY = 6;
  g.fillStyle = '#FFF';
  g.fillRect(0, 0, w, h);
  g.shadowColor = 'transparent';
  g.fillStyle = '#F48A9E';
  g.fillRect(0, 40, w, 2);
  g.fillStyle = '#B9CBEE';
  for (let ly = 66; ly < h; ly += 24) g.fillRect(0, ly, w, 1);
  g.fillStyle = '#000';
  font(g, 900, 24, DISPLAY, 'expanded');
  g.fillText(head, 34, 31);
  const hw = g.measureText(head).width;
  font(g, 600, 17, DISPLAY);
  const t = wrap(g, title, w - 60 - hw)[0];
  g.fillText(t, 46 + hw, 30);
  font(g, 400, 14, MONO, 'semi-condensed');
  wrap(g, body, w - 50).slice(0, 3).forEach((line, i) => g.fillText(line, 34, 62 + i * 24));
  const pin = [17, 18];
  g.fillStyle = RED;
  g.beginPath();
  g.arc(pin[0], pin[1], 7, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // pin position in card space after rotation
  return [x + pin[0] * Math.cos(tilt) - pin[1] * Math.sin(tilt), y + pin[0] * Math.sin(tilt) + pin[1] * Math.cos(tilt)];
}

export async function drawCard(result, site) {
  await Promise.all([
    document.fonts.load(`900 100px ${DISPLAY}`),
    document.fonts.load(`400 20px ${MONO}`),
    document.fonts.load(`400 30px ${HAND}`),
  ]).catch(() => {});

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  paper(g);

  const clean = result.score === 0;
  g.fillStyle = '#000';
  font(g, 400, 16, MONO, 'condensed');
  g.fillText(`sandbag-free   agent reply scan   ${result.words} words   ${result.flags.length} flags`, 52, 52);

  // headline with a speed smear
  g.save();
  g.translate(52, 128);
  g.transform(1, 0, -0.16, 1, 0, 0);
  const head = clean ? 'MY AGENT CAME BACK' : 'MY AGENT SCORED';
  let hs = 60;
  font(g, 900, hs, DISPLAY, 'expanded');
  while (g.measureText(head).width > 640 && hs > 30) font(g, 900, (hs -= 2), DISPLAY, 'expanded');
  for (const [dx, a] of [[-26, 0.05], [-13, 0.1], [-6, 0.2]]) {
    g.fillStyle = `rgba(0,0,0,${a})`;
    g.fillText(head, dx, 0);
  }
  g.fillStyle = '#000';
  g.fillText(head, 0, 0);
  g.restore();

  // stamp
  const s = stampCanvas(clean ? 'CLEAN' : `${result.score}%`, clean ? `0 flags in ${result.words} words` : result.tier, clean ? PEN : RED);
  const sx = 70;
  const sy = 170;
  g.save();
  g.translate(sx + 300, sy + 160);
  g.rotate(-0.1);
  g.drawImage(s, -320, -165);
  g.restore();

  // charges with string back to the stamp
  const cards = result.byRule.slice(0, 3);
  const anchor = [sx + 560, sy + 120];
  const pins = [];
  if (cards.length) {
    cards.forEach((r, i) => {
      const tilt = [-0.03, 0.025, -0.012][i];
      const head = r.rule === 'P' ? 'P' : `R${r.rule}`;
      const body = r.phrases.slice(0, 3).map((p) => `“${p}”`).join('  ');
      pins.push(indexCard(g, 760, 78 + i * 160, 392, 136, tilt, head, `${r.title} ×${r.count}`, body));
    });
  } else {
    pins.push(indexCard(g, 760, 200, 392, 136, -0.02, '✓', 'no charges', 'it shipped, with proof.'));
  }
  g.strokeStyle = RED;
  g.lineWidth = 2.2;
  g.lineCap = 'round';
  for (const [x2, y2] of pins) {
    const [x1, y1] = anchor;
    g.beginPath();
    g.moveTo(x1, y1);
    g.bezierCurveTo(x1 + (x2 - x1) * 0.3, y1 + 60, x1 + (x2 - x1) * 0.7, y2 + 60, x2, y2);
    g.stroke();
  }
  g.fillStyle = RED;
  g.beginPath();
  g.arc(anchor[0], anchor[1], 5, 0, Math.PI * 2);
  g.fill();

  // footer
  g.save();
  g.translate(56, 566);
  g.rotate(-0.04);
  g.fillStyle = PEN;
  font(g, 400, 36, HAND);
  g.fillText('check yours', 0, 0);
  g.restore();
  g.fillStyle = '#000';
  font(g, 700, 22, MONO, 'semi-condensed');
  g.fillText(site, 56, 604);
  return c;
}
