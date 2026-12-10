// F6 surprise drawings, brushed every frame while one is alive. Every stroke stays below the text
// (y >= view.textBottom, in world units), uses palette colours and p5.brush only,
// and stays beside Father Brown (x within 110 of 300). No boxes, blur or glow.
// Uses: AR.WORLD, AR.paint.
// Adds: AR.surpriseArt = { LIFE (ms per kind), draw(p, pal, kind, t, view) }, t = 0..1 over the life.
window.AR = window.AR || {};
(() => {
  const { GROUND } = AR.WORLD;
  const { washShape, strokeLine, circlePts } = AR.paint;
  const LIFE = { fox: 6000, lamp: 2500, flock: 9000, star: 1800, moth: 4000, wisp: 4500 };

  // a stroke or shape point is never higher than the text bottom
  const low = (view, y) => Math.max(y, view.textBottom + 4);

  // 0 at the start and end, 1 in between: how far a surprise has come in.
  const inOut = (t) => Math.max(0, Math.min(1, Math.min(t, 1 - t) * 6));

  // a small V of birds comes near, crosses behind Father Brown's head and goes away again, wings flapping
  function flock(p, pal, t, view) {
    const size = inOut(t), x0 = 242 + t * 146, base = low(view, 372 - t * 25 + 24);
    if (size < 0.1) return;
    for (let k = 0; k < 7; k++) {
      const side = k % 2 ? 1 : -1, row = Math.ceil(k / 2);
      const bx = x0 - row * 15 * size, by = low(view, base + side * row * 7 * size);
      const flap = Math.sin(t * 110 + k) * 4 * size;
      strokeLine("paint", pal.bird, 0.6 * size, bx, by, bx + 6 * size, low(view, by - 3 * size + flap));
      strokeLine("paint", pal.bird, 0.6 * size, bx + 6 * size, low(view, by - 3 * size + flap), bx + 12 * size, by);
    }
  }

  // a fox comes up from the bottom edge, trots past Father Brown and goes down again: brush body, ears, tail and four legs
  function fox(p, pal, t, view) {
    const x = 220 + t * 160, g = GROUND + (1 - inOut(t)) * 70, ph = t * 90, fur = pal.skyBottom;   // the scene's dusk colour, so it shows on the dark ground
    const s = (a) => Math.sin(ph + a) * 4;
    for (const [dx, a] of [[-9, 0], [-5, 2], [6, 1], [10, 3]]) strokeLine("paint", fur, 1.2, x + dx, low(view, g - 12), x + dx + s(a), g);
    washShape([[x - 12, g - 11], [x - 11, g - 18], [x, g - 20], [x + 11, g - 18], [x + 13, g - 11], [x, g - 8]].map(([a, b]) => [a, low(view, b)]), fur);
    washShape(circlePts(x + 15, low(view, g - 20), 5), fur);
    washShape([[x + 16, g - 24], [x + 18, g - 31], [x + 21, g - 24]].map(([a, b]) => [a, low(view, b)]), fur);
    washShape([[x + 19, g - 22], [x + 26, g - 21], [x + 19, g - 18]].map(([a, b]) => [a, low(view, b)]), fur);
    strokeLine("paint", fur, 2, x - 12, low(view, g - 14), x - 26, low(view, g - 17 + Math.sin(ph) * 2));
  }

  // a small lantern stands beside Father Brown; its flame goes out and comes back a few times
  function lamp(p, pal, t, view) {
    const x = 372, g = GROUND + (1 - inOut(t)) * 60;   // it comes up from the bottom edge
    if (g - 42 < view.textBottom + 4) return;
    const on = t < 0.25 || (t > 0.35 && t < 0.45) || (t > 0.55 && t < 0.62) || t > 0.72;
    washShape([[x - 11, g], [x + 11, g], [x + 8, g - 5], [x - 8, g - 5]], pal.lamp);
    washShape([[x - 9, g - 25], [x + 9, g - 25], [x + 4, g - 31], [x - 4, g - 31]], pal.lamp);
    for (const d of [-1, 1]) {
      strokeLine("paint", pal.lamp, 0.6, x + d * 8, g - 5, x + d * 8, g - 25);
      strokeLine("paint", pal.lamp, 0.5, x + d * 4, g - 31, x, g - 39);
    }
    if (on) washShape([[x - 4, g - 8], [x - 5, g - 13], [x, g - 22], [x + 5, g - 13], [x + 4, g - 8]], pal.win);
    else strokeLine("paint", pal.lamp, 0.5, x, g - 8, x, g - 13);
  }

  // a shooting star: a bright head and a short brushed tail, falling to the left
  function star(p, pal, t, view) {
    const x = 300 - t * 100, y = low(view, view.textBottom + 12 + t * 70);
    const tx = x + 80, ty = low(view, y - 32);
    strokeLine("paint", pal.win, 1, tx, ty, x, y);
    strokeLine("paint", pal.win, 0.5, tx + 14, low(view, ty - 6), x + 10, low(view, y - 3));
    washShape(circlePts(x, y, 4), pal.win);
  }

  // a moth circles in the room, a looping brushed flight with a flutter
  function moth(p, pal, t, view) {
    const cx = 246 + t * 108, cy = low(view, view.textBottom + 50 + Math.sin(t * 5) * 14);
    const x = cx + Math.sin(t * 26) * 22, y = low(view, cy + Math.sin(t * 39) * 12);
    const f = Math.abs(Math.sin(t * 90));   // wing beat: 0 closed, 1 open
    const w = 6 + 14 * f, h = 14 - 6 * f;
    for (const d of [-1, 1]) {
      // upper wing (big) and lower wing (small), dark so it reads on the pale room
      washShape([[x, y], [x + d * w, low(view, y - h)], [x + d * (w + 4), low(view, y - h * 0.2)], [x + d * w * 0.6, low(view, y + 3)]], pal.figure);
      washShape([[x, y + 1], [x + d * w * 0.7, low(view, y + 3)], [x + d * w * 0.5, low(view, y + 10)], [x, low(view, y + 6)]], pal.bird);
    }
    strokeLine("paint", pal.figure, 0.8, x, low(view, y - 5), x, low(view, y + 9));
    strokeLine("paint", pal.figure, 0.4, x, low(view, y - 5), x - 5, low(view, y - 12));
    strokeLine("paint", pal.figure, 0.4, x, low(view, y - 5), x + 5, low(view, y - 12));
  }

  // a bank of mist rises slowly and thins away, for the remembering scene: five wide, light, overlapping washes
  function wisp(p, pal, t, view) {
    const y0 = Math.max(view.textBottom + 60, GROUND - 25 - t * 45);
    brush.noStroke();
    brush.noFill();
    brush.wash(pal.cloud, 130 * Math.sin(Math.PI * t));
    for (let k = 0; k < 5; k++) {
      const x = 300 + [-38, 30, -12, 42, 4][k] + Math.sin(t * 4 + k * 2) * 8, y = y0 - k * 6, wide = 58 - k * 4, high = 9 + (k % 2) * 3;   // pointed at both ends
      brush.beginShape(0.5);
      for (let n = 0; n < 24; n++) {
        const a = n / 24 * Math.PI * 2, bump = 1 + 0.14 * Math.sin(a * 3 + k * 2 + t * 5);
        brush.vertex(x + Math.cos(a) * wide * Math.min(bump, 1.05), y + Math.sin(a) * Math.abs(Math.sin(a)) * high * bump);
      }
      brush.endShape(true);
    }
    brush.noWash();
  }

  const DRAW = { flock, fox, lamp, star, moth, wisp };

  function draw(p, pal, kind, t, view) {
    p.randomSeed(23);
    DRAW[kind](p, pal, t, view);
  }

  AR.surpriseArt = { LIFE, draw };
})();
