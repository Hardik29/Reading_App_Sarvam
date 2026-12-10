// Birds and leaves, brushed every frame while any are alive.
// Uses: AR.WORLD, AR.paint.
// Adds: AR.particles = { spawn(kind, now, view), draw(p, pal, now, slow), clear(), count() }.
//   view = { top } (world y at the top of the screen).
window.AR = window.AR || {};
(() => {
  const { W: WORLD_W, BOTTOM } = AR.WORLD;
  const { strokeLine } = AR.paint;

  // ---------- birds and leaves ----------
  const list = [];

  function spawn(kind, now, view) {
    if (kind === "bird") {
      list.push({ kind, born: now, life: 16000, x: -40, y: 330 + Math.random() * 60, seed: Math.random() * 1000 });
    } else {
      list.push({ kind, born: now, life: 7000 + Math.random() * 3000, x: -10,
        y: view.top + (BOTTOM - view.top) * (0.35 + Math.random() * 0.4), spin: Math.random() * 6, seed: Math.random() * 1000 });
    }
  }

  function draw(p, pal, now, slow) {
    for (let i = list.length - 1; i >= 0; i--) {
      const q = list[i];
      const t = (now - q.born) / q.life;
      if (t >= 1) { list.splice(i, 1); continue; }
      p.randomSeed(q.seed);
      if (q.kind === "bird") {
        const x = -40 + t * (WORLD_W + 120), y = q.y - t * 30;
        for (let k = 0; k < 4; k++) {
          const bx = x + k * 13, by = y + (k % 2) * 6, flap = Math.sin(now / (90 * slow) + k) * 3;
          strokeLine("pen", pal.bird, 0.8, bx, by, bx + 4, by - 3 + flap);
          strokeLine("pen", pal.bird, 0.8, bx + 4, by - 3 + flap, bx + 8, by);
        }
      } else {
        const x = q.x + t * (WORLD_W + 40), y = q.y + Math.sin(t * 6 + q.spin) * 18 + t * 60;
        const a = t * 8 + q.spin;
        strokeLine("marker", pal.leaf, 0.5, x, y, x + Math.cos(a) * 6, y + Math.sin(a) * 3);
      }
    }
  }

  AR.particles = {
    spawn, draw,
    clear() { list.length = 0; },
    count() { return list.length; },
  };
})();
