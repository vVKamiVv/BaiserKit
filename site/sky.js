/* The hub's falling sky, the background of every Baiser site. burst() throws sparks out of a point. */
export const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const COLOURS = ["#e5c07b", "#c9d1e6", "#f2619a"];
const any = (list) => list[Math.floor(Math.random() * list.length)];

export function sky(canvas) {
  const g = canvas.getContext("2d");
  let w = 0, h = 0, motes = [], bits = [], last = 0;
  const born = (top) => { const near = Math.random(); return { x: Math.random() * w, y: top ? -10 : Math.random() * h, s: 0.6 + near * 1.6, v: 5 + near * 18, c: any(COLOURS), still: Math.random() < 0.55 }; };
  const size = () => {
    const d = Math.min(2, devicePixelRatio || 1);
    w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = w * d; canvas.height = h * d;
    g.setTransform(d, 0, 0, d, 0, 0);
    motes = Array.from({ length: Math.round(Math.min(120, (w * h) / 12000)) }, () => born(false));
    draw(0);
  };
  function star(x, y, r) {
    g.beginPath();
    for (let i = 0; i < 8; i += 1) { const a = (i * Math.PI) / 4, k = i % 2 ? r * 0.28 : r; g.lineTo(x + Math.sin(a) * k, y - Math.cos(a) * k); }
    g.fill();
  }
  function draw(dt) {
    g.clearRect(0, 0, w, h);
    motes.forEach((m, i) => {
      if (!m.still) { m.y += m.v * dt; m.x += m.v * dt * 0.12; if (m.y > h + 20) motes[i] = born(true); }
      g.globalAlpha = m.still ? 0.4 : 0.8; g.fillStyle = m.c;
      g.beginPath(); g.arc(m.x, m.y, m.s * (m.still ? 0.55 : 0.8), 0, 7); g.fill();
    });
    bits = bits.filter((b) => (b.t += dt / b.life) < 1);
    bits.forEach((b) => { g.globalAlpha = 1 - b.t; g.fillStyle = b.c; const k = 1 - (1 - b.t) ** 3; star(b.x + b.dx * k, b.y + b.dy * k + 90 * b.t * b.t, b.r * (1 - b.t * 0.6)); });
    g.globalAlpha = 1;
  }
  function tick(t) { const dt = Math.max(0, Math.min(0.05, (t - last) / 1000)); last = t; if (!document.hidden) draw(dt); requestAnimationFrame(tick); }
  addEventListener("resize", size);
  size();
  if (!REDUCED) requestAnimationFrame((t) => { last = t; tick(t); });
  return { burst(x, y, n = 24, far = 260) { if (REDUCED) return; for (let i = 0; i < n; i += 1) { const a = Math.random() * Math.PI * 2, d = far * (0.3 + Math.random() * 0.7); bits.push({ t: 0, life: 0.7 + Math.random() * 0.8, x, y, dx: Math.cos(a) * d, dy: Math.sin(a) * d, r: 3 + Math.random() * 7, c: any(COLOURS) }); } } };
}
