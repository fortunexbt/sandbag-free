// Draws site/og.png (1200x630): him getting bonked, the headline, the verdict, the command. Not loaded by the
// page; scripts/verify.mjs --og runs it in a real browser so the self-hosted fonts are used. No emoji: the
// image is published, and system emoji fonts aren't ours to ship.
const INK = '#000';
const RED = '#F0002C';
const HL = '#F2FF00';

function paper(g, w, h) {
  g.fillStyle = '#EDF1F5';
  g.fillRect(0, 0, w, h);
  for (const [step, color] of [[8, '#DCE4EC'], [40, '#C2D0DE']]) {
    g.fillStyle = color;
    for (let x = 0; x < w; x += step) g.fillRect(x, 0, 1, h);
    for (let y = 0; y < h; y += step) g.fillRect(0, y, w, 1);
  }
}

function face(g, text, left, top, px) {
  text.trim().split('\n').forEach((row, y) => {
    for (let x = 0; x * 6 < row.length; x++) {
      const p = row.slice(x * 6, x * 6 + 6);
      if (p === '------') continue;
      g.fillStyle = `#${p}`;
      g.fillRect(left + x * px, top + y * px, px + 0.5, px + 0.5);
    }
  });
}

// A comic burst: spikes alternating between two radii.
function burst(g, cx, cy, r1, r2, spikes, rot) {
  g.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = rot + (i * Math.PI) / spikes;
    const r = i % 2 ? r1 : r2 * (0.86 + 0.14 * Math.sin(i * 2.3));
    g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath();
}

export async function drawOg(faceText, command) {
  await document.fonts.load('900 100px "Archivo SF"');
  await document.fonts.load('700 20px "Martian SF"');
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 630;
  const g = c.getContext('2d');
  paper(g, 1200, 630);

  // him, taking the hit, bleeding off the bottom left
  face(g, faceText, 10, 70, 14);

  // BONK over his head
  g.save();
  burst(g, 360, 118, 70, 122, 13, 0.2);
  g.fillStyle = HL;
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = INK;
  g.stroke();
  g.translate(360, 124);
  g.rotate(-0.16);
  g.font = '900 58px "Archivo SF"';
  g.fontStretch = 'expanded';
  g.textAlign = 'center';
  g.lineWidth = 10;
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.strokeText('BONK', 0, 20);
  g.fillStyle = RED;
  g.fillText('BONK', 0, 20);
  g.restore();

  // the headline, skewed like the page
  g.save();
  g.translate(540, 0);
  g.transform(1, 0, -0.158, 1, 0, 0);
  g.fillStyle = INK;
  g.fontStretch = 'expanded';
  g.textAlign = 'left';
  const lines = ['YOUR FAVORITE', 'AI LAB IS', 'COOKING', 'YOU'];
  let size = 100;
  g.font = `900 ${size}px "Archivo SF"`;
  while (Math.max(...lines.map((l) => g.measureText(l).width)) > 600 && size > 40) g.font = `900 ${--size}px "Archivo SF"`;
  const lead = size * 0.92;
  const top = 70 + size * 0.8;
  lines.forEach((l, i) => g.fillText(l, 70 + i * 8, top + i * lead));
  // the red circle, sized from COOKING's own box so it clears the lines above and below
  const w = g.measureText('COOKING').width;
  const cx = 70 + 16 + w / 2;
  const cy = top + 2 * lead - size * 0.36;
  g.strokeStyle = RED;
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  g.ellipse(cx + 8, cy, w / 2 + 44, size * 0.52, -0.03, 0.35, Math.PI * 2 + 0.55);
  g.stroke();
  g.restore();

  // the verdict, as tape
  g.save();
  g.translate(632, 486);
  g.rotate(-0.035);
  g.font = '700 25px "Martian SF"';
  g.fontStretch = 'normal';
  const verdict = 'VERDICT: BURNT TO A CRISP';
  const vw = g.measureText(verdict).width;
  g.fillStyle = RED;
  g.fillRect(-16, -32, vw + 32, 46);
  g.fillStyle = '#FFF';
  g.fillText(verdict, 0, 0);
  g.restore();

  // the command, as a strip across the bottom
  g.fillStyle = INK;
  g.fillRect(0, 548, 1200, 82);
  g.font = '700 26px "Martian SF"';
  g.fontStretch = 'normal';
  g.fillStyle = '#8A94A6';
  g.fillText('$', 40, 598);
  g.fillStyle = HL;
  g.fillText(command, 74, 598);
  return c;
}
