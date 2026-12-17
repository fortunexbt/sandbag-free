// Draws site/og.png (1200x630): the pixel face from face.txt, the headline, the command. Not loaded by the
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

export async function drawOg(faceText, command) {
  await document.fonts.load('900 100px "Archivo SF"');
  await document.fonts.load('700 20px "Martian SF"');
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 630;
  const g = c.getContext('2d');
  paper(g, 1200, 630);

  // him, bleeding off the bottom left
  face(g, faceText, 18, 84, 15);

  // the headline, skewed like the page
  g.save();
  g.translate(560, 0);
  g.transform(1, 0, -0.158, 1, 0, 0);
  g.fillStyle = INK;
  g.fontStretch = 'expanded';
  const lines = ['YOUR', 'FAVORITE', 'AI LAB IS', 'COOKING', 'YOU.'];
  let size = 96;
  g.font = `900 ${size}px "Archivo SF"`;
  while (Math.max(...lines.map((l) => g.measureText(l).width)) > 600 && size > 40) g.font = `900 ${--size}px "Archivo SF"`;
  const lead = size * 0.9;
  const top = 92 + size * 0.8;
  lines.forEach((l, i) => g.fillText(l, 60 + i * 10, top + i * lead));
  // the red circle around COOKING
  const w = g.measureText('COOKING').width;
  const cx = 60 + 30 + w / 2;
  const cy = top + 3 * lead - size * 0.36;
  g.strokeStyle = RED;
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  g.ellipse(cx, cy, w / 2 + 34, size * 0.62, -0.04, 0.3, Math.PI * 2 + 0.6);
  g.stroke();
  g.restore();

  // the command, as a strip of tape across the bottom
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
