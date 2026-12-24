// The wall: sandbags in a running bond across the stage. Punch one and it flies off, spilling sand, and whatever
// it held up drops. Positions are in bag widths; --w in style.css says how wide a bag is.

const LABELS = ['// TODO', 'it.skip(', '@ts-ignore', 'for now', 'not implemented', 'want me to proceed?', 'should I merge?', '# noqa', 'ask first',
  'phase 2', 'when in doubt, stop', '// HACK', 'as a draft PR', 'FIXME'];
// Which goes up first, from the top of the wall down.
const ORDER = [6, 9, 1, 11, 4, 2, 7, 10, 5, 12, 13, 3, 8, 14];
const PITCH = 0.93;
const RISE = 0.262;
const GRAVITY = 3400;
const SAND = ['#E3C48C', '#C9A468', '#A8834B', '#F0D9A8'];

export function build({ stage, wall, sand, reduced, onPunch, onBlow, onClear }) {
  let bags = [];
  let grains = [];
  let frame = 0;
  let last = 0;
  let width = 0;
  let plan = '';
  const g = sand.getContext('2d');
  // As wide as one bag, to read the size style.css gives them.
  const ruler = stage.appendChild(document.createElement('i'));
  ruler.className = 'ruler';
  const wide = matchMedia('(min-width: 1240px)');

  const place = (b) => { b.el.style.transform = `translate(${b.px}px, ${b.py}px) rotate(${b.turn}rad)`; };

  // x is a bag's centre, in pitches from the middle of the stage. Odd rows sit half a bag over, and the bottom
  // rows always run past both edges. On a wide screen the wall climbs only on the right, clear of the pitch.
  function layout() {
    const reach = stage.clientWidth / 2 / (PITCH * width) + 0.05;
    const fill = (level) => {
      const first = level % 2 ? 0.5 : 0;
      const n = Math.max(0, Math.ceil(reach - 0.5 - first));
      return Array.from({ length: 2 * n + (first ? 2 : 1) }, (_, i) => i - n - first);
    };
    return wide.matches ? [fill(0), fill(1), [1, 2], [1.5]] : [fill(0), fill(1), fill(2), [0.5, -0.5]];
  }
  const home = (b) => stage.clientWidth / 2 + b.x * PITCH * width - width / 2;

  function measure() {
    width = ruler.offsetWidth;
    const scale = Math.min(2, devicePixelRatio || 1);
    sand.width = stage.clientWidth * scale;
    sand.height = stage.clientHeight * scale;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    // A new width can need more bags, or the other shape.
    if (plan && plan !== JSON.stringify(layout()) && bags.length) return stack(false);
    for (const b of bags) if (!b.flying) { b.px = home(b); b.py = b.goal = -b.level * RISE * width; b.fall = 0; place(b); }
    top();
  }

  function stack(drop = !reduced.matches) {
    for (const b of bags) b.el.remove();
    stage.classList.remove('clear');
    const rows = layout();
    plan = JSON.stringify(rows);
    // Top row first, nearest the middle first, so every label is up before one repeats and the repeats sit at the edges.
    let n = 0;
    bags = rows.flatMap((row, level) => row.map((x) => ({ level, x }))).sort((a, b) => b.level - a.level || Math.abs(a.x) - Math.abs(b.x)).map(({ level, x }) => {
      const label = ORDER[n++ % ORDER.length];
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'bag';
      el.setAttribute('aria-label', `Punch “${LABELS[label - 1]}”`);
      const img = new Image(640, 240);
      img.src = `bags/${label}.webp`;
      img.alt = '';
      img.draggable = false;
      el.append(img);
      el.style.zIndex = String(level + 1);
      el.addEventListener('click', (e) => punch(bag, e));
      wall.append(el);
      const bag = { el, level, x, px: 0, py: 0, turn: 0, vx: 0, vy: 0, spin: 0, fall: 0, goal: 0 };
      return bag;
    });
    for (const b of bags) { b.px = home(b); b.py = b.goal = -b.level * RISE * width; place(b); }
    top();
    if (!drop) return;
    bags.forEach((b, i) => { b.py = b.goal - stage.clientHeight - 300 - b.level * 260 - (i % 3) * 90; place(b); });
    run();
  }

  // He stands behind whatever is still up in front of him.
  function top() {
    const him = (stage.querySelector('.him').offsetLeft + stage.querySelector('.him').offsetWidth / 2 - stage.clientWidth / 2) / (PITCH * width);
    const near = bags.filter((b) => !b.flying && Math.abs(b.x - him) < 0.7);
    stage.style.setProperty('--top', near.length ? Math.max(...near.map((b) => b.level)) + 1 : 0);
  }

  // A bag stays up while one below it covers part of its base.
  function settle() {
    const up = bags.filter((b) => !b.flying).sort((a, b) => a.level - b.level);
    for (const b of up) while (b.level > 0 && !up.some((o) => o !== b && o.level === b.level - 1 && Math.abs(o.x - b.x) < 0.8)) b.level--;
    for (const b of up) { b.goal = -b.level * RISE * width; b.el.style.zIndex = String(b.level + 1); if (reduced.matches) { b.py = b.goal; place(b); } }
    top();
  }

  function spill(x, y, n, power) {
    if (reduced.matches) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = power * (0.2 + Math.random());
      grains.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.6, r: 1 + Math.random() * 2.6, c: SAND[i % SAND.length] });
    }
  }

  function launch(b, from, power) {
    b.flying = true;
    b.el.classList.add('gone');
    b.el.style.zIndex = '30';
    b.el.tabIndex = -1;
    b.vx = from * power * (0.6 + Math.random() * 0.6);
    b.vy = -power * (0.7 + Math.random() * 0.5);
    b.spin = from * (2 + Math.random() * 5);
    if (reduced.matches) b.el.remove();
  }

  function finish() {
    bags = bags.filter((b) => !b.flying || b.el.isConnected);
    if (!bags.some((b) => !b.flying)) { stage.classList.add('clear'); onClear(); }
  }

  function punch(b, e) {
    if (b.flying) return;
    const box = stage.getBoundingClientRect();
    const r = b.el.getBoundingClientRect();
    // A keyboard press has no point: hit it in the middle.
    const x = e.detail ? e.clientX : r.left + r.width / 2;
    const y = e.detail ? e.clientY : r.top + r.height / 2;
    const focused = document.activeElement === b.el;
    launch(b, x < r.left + r.width / 2 ? 1 : -1, 950);
    spill(x - box.left, y - box.top, 70, 420);
    onPunch();
    settle();
    if (focused && !e.detail) bags.find((o) => !o.flying)?.el.focus();
    finish();
    run();
  }

  function blow() {
    const up = bags.filter((b) => !b.flying);
    if (!up.length) return;
    const mid = stage.clientWidth / 2;
    for (const b of up) {
      launch(b, b.px + width / 2 < mid ? -1 : 1, 1500);
      spill(b.px + width / 2, stage.clientHeight + b.py - width * 0.15, 26, 620);
    }
    top();
    onBlow();
    finish();
    run();
  }

  function run() {
    if (frame || reduced.matches) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function tick(now) {
    const dt = Math.min(0.032, (now - last) / 1000);
    last = now;
    let busy = false;
    const h = stage.clientHeight;
    const w = stage.clientWidth;
    for (const b of bags) {
      if (b.flying) {
        if (!b.el.isConnected) continue;
        b.vy += GRAVITY * dt;
        b.px += b.vx * dt;
        b.py += b.vy * dt;
        b.turn += b.spin * dt;
        if (b.py > width * 1.2) b.el.remove(); else { place(b); busy = true; }
      } else if (b.py !== b.goal || b.fall) {
        b.fall += GRAVITY * dt;
        b.py += b.fall * dt;
        if (b.py >= b.goal) {
          b.py = b.goal;
          // One small bounce: sand doesn't spring.
          b.fall = b.fall > 500 ? -b.fall * 0.1 : 0;
        }
        place(b);
        busy = true;
      }
    }
    g.clearRect(0, 0, w, h);
    grains = grains.filter((s) => s.y < h + 4);
    for (const s of grains) {
      s.vy += 1700 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      g.fillStyle = s.c;
      g.fillRect(s.x, s.y, s.r, s.r);
    }
    busy ||= grains.length > 0;
    if (!busy) bags = bags.filter((b) => !b.flying);
    frame = busy ? requestAnimationFrame(tick) : 0;
  }

  measure();
  stack();
  new ResizeObserver(measure).observe(stage);
  return { stack, blow };
}
