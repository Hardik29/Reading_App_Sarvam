// One p5.brush feeling per scene, drawn over the scene images (js/stage/stage.js says when).
// Every stroke stays below the text (y >= view.textBottom + 4, world units) and a frame has 16 strokes at most.
// Uses: AR.WORLD, AR.paint, AR.layers.point, the global `brush`.
// Adds: AR.emotion = { PLAN, draw(p, pal, scene, t, view) }; PLAN[scene] = { on, rest (ms), once }, t = 0..1 over `on`.
window.AR = window.AR || {};
(() => {
  const { W: WORLD_W, BOTTOM } = AR.WORLD;
  const { washShape, strokeLine, strokeCurve } = AR.paint;

  const PLAN = {
    seafront: { on: 16000, rest: 6000, once: false },
    memory: { on: 8000, rest: 6000, once: false },
    wind: { on: 5000, rest: 3000, once: false },
    twilight: { on: 12000, rest: 8000, once: false },
    room: { on: 8000, rest: 6000, once: false },
    dark: { on: 10000, rest: 0, once: true },
    idea: { on: 4000, rest: 8000, once: false },
    release: { on: 2500, rest: 0, once: true },
  };

  const topOf = (view) => view.textBottom + 4;
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const easeOut = (v) => 1 - (1 - v) * (1 - v);
  // A fixed "random" number 0..1 for stroke k, so a stroke keeps its shape from frame to frame.
  const rnd = (k, n) => { const v = Math.sin(k * 127.1 + n * 311.7) * 43758.5; return v - Math.floor(v); };
  // 0 at both ends of the run, 1 in between: strokes come and go softly.
  const inOut = (t) => clamp01(Math.min(t, 1 - t) * 7);
  const LEFT = (view) => view.left, RIGHT = (view) => WORLD_W - view.left;

  // A point of the backdrop image (fractions of its width and height) in world units; null without an image.
  function onImage(fx, fy, view) {
    const at = AR.layers.point(fx, fy);
    return at && { x: at.x / view.scale + view.left, y: at.y / view.scale + view.top };
  }

  // A bird: two wing strokes. flap = -1..1.
  function bird(color, x, y, size, flap) {
    const tip = y - 4 * size + flap * 4 * size;
    strokeLine("paint", color, 0.75 * size, x, y, x + 8 * size, tip);
    strokeLine("paint", color, 0.75 * size, x + 8 * size, tip, x + 16 * size, y);
  }

  const DRAW = {
    // calm: a small flock of gulls crosses
    seafront(pal, t, view) {
      const x = LEFT(view) - 70 + t * (RIGHT(view) - LEFT(view) + 80);
      const y = Math.max(300 - t * 17, topOf(view) + 12);
      for (let k = 0; k < 4; k++) bird(pal.bird, x + k * 16, y + (k % 2) * 8, 0.8, Math.sin(t * 100 + k));
    },

    // uncertainty: slow streaks of mist drift over the water
    memory(pal, t, view) {
      for (let k = 0; k < 4; k++) {
        const y = Math.max(345 + k * 21, topOf(view) + 24 + k * 8);
        const x = LEFT(view) + [-40, 70, 10, 95][k] + t * (30 + k * 8);
        const pts = [];
        for (let n = 0; n < 5; n++) pts.push([x + n * 42, y + Math.sin(n * 1.3 + k * 2 + t * 3) * 5, Math.sin((n + 0.6) / 5 * Math.PI)]);
        strokeCurve("mist", pal.cloud, 0.5 + 3 * inOut(t), pts);
      }
    },

    // unrest: leaves blow past, with quick strokes of wind
    wind(pal, t, view) {
      const wide = RIGHT(view) - LEFT(view);
      for (let k = 0; k < 6; k++) {
        const u = t * 1.6 - k * 0.11;
        if (u < 0 || u > 1) continue;
        const x = LEFT(view) - 20 + u * (wide + 40), y = Math.max(320 + rnd(k, 1) * 150 + Math.sin(u * 8 + k) * 18, topOf(view) + 14);
        leaf(pal.leaf, x, y, 7 + rnd(k, 2) * 3, u * 10 + k);
      }
      for (let k = 0; k < 3; k++) {
        const u = (t - 0.08 - k * 0.3) / 0.3;
        if (u < 0 || u > 1) continue;
        const x = LEFT(view) - 120 + u * (wide + 130), y = Math.max(400 + k * 32, topOf(view) + 10);
        strokeCurve("paint", pal.cloud, 1.4, [[x, y, 0.3], [x + 40, y - 5, 1], [x + 80, y + 2, 1], [x + 115, y - 3, 0.2]]);
      }
    },

    // loneliness: birds go home, smaller and smaller
    twilight(pal, t, view) {
      const x = LEFT(view) - 60 + t * (RIGHT(view) - LEFT(view));
      const size = 0.85 - t * 0.6;
      const y = Math.max(268 - t * 8, topOf(view) + 14);
      for (let k = 0; k < 5; k++) bird(pal.bird, x + (k % 3) * 24 * size + k * 4, y + k * 6 * size, size, Math.sin(t * 80 + k * 1.3));
    },

    // curiosity: dust turns in the light under the window
    room(pal, t, view) {
      for (let k = 0; k < 10; k++) {
        const at = onImage(0.29 + (k + rnd(k, 1)) * 0.038, 0.72 + rnd(k, 2) * 0.22, view);
        if (!at) return;
        const turn = t * 5 + k * 2, x = at.x + Math.sin(turn) * 9, y = at.y - t * 14 + Math.cos(turn) * 5;
        if (y < topOf(view) + 8) continue;
        const size = inOut(t) * (0.8 + rnd(k, 3) * 0.5);
        if (size > 0.05) strokeLine("paint", pal.win, 1.3 * size, x - 5 * size, y + 2 * size, x + 5 * size, y - 2 * size);
      }
    },

    // dread: charcoal strokes creep in from both sides, and stay
    dark(pal, t, view) {
      const top = topOf(view) + 8, high = BOTTOM - 20 - top;
      for (let k = 0; k < 16; k++) {
        const j = k >> 1, right = k % 2;
        const grow = easeOut(clamp01(t * 1.8 - rnd(k, 1) * 0.8));
        if (grow < 0.02 || high < 10) continue;
        const edge = right ? RIGHT(view) + 4 : LEFT(view) - 4, long = (38 + rnd(k, 2) * 40) * grow * (right ? -1 : 1);
        const y = top + high * (j + 0.2 + rnd(k, 3) * 0.6) / 8;
        const slant = (rnd(k, 4) - 0.35) * 45, reach = (f, n) => Math.max(top, Math.min(BOTTOM, y + slant * grow * f + (rnd(k, n) - 0.5) * 7));
        strokeCurve("charcoal", pal.tree, 4, [[edge, y, 1.3], [edge + long * 0.4, reach(0.4, 5), 1.1], [edge + long * 0.75, reach(0.75, 6), 0.8], [edge + long, reach(1, 7), 0.3]]);
      }
    },

    // surprise: a few warm sparks rise from the lamp
    idea(pal, t, view) {
      const lamp = onImage(0.163, 0.61, view);
      if (!lamp || lamp.x < LEFT(view)) return;
      for (let k = 0; k < 5; k++) {
        const u = (t - k * 0.1) / 0.55;
        if (u <= 0 || u >= 1) continue;
        const path = (v) => [lamp.x + (rnd(k, 1) - 0.5) * 60 * v + Math.sin(v * 7 + k) * 4, lamp.y - 75 * v];
        const a = path(u), b = path(Math.min(1, u + 0.1));
        if (b[1] < topOf(view) + 4) continue;
        strokeLine("paint", pal.win, 1.5 * (1 - u * 0.6), a[0], a[1], b[0], b[1]);
      }
    },

    // joy: one burst of bright paint around Father Brown
    release(pal, t, view) {
      if (t >= 1) return;
      const colors = [pal.disc, pal.sea, pal.win];
      for (let k = 0; k < 16; k++) {
        const angle = -Math.PI * (k + 0.2 + rnd(k, 1) * 0.6) / 16, far = (45 + rnd(k, 2) * 95) * easeOut(t);
        const x = 300 + Math.cos(angle) * far, y = Math.max(440 + Math.sin(angle) * far + t * t * 60, topOf(view) + 10);
        const size = (2.5 + rnd(k, 3) * 4.5) * clamp01((1 - t) * 4);
        fleck(colors[k % 3], x, y, size, angle, k);
      }
    },
  };

  // A pointed leaf, turned by angle.
  function leaf(color, x, y, size, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const shape = [[-1, 0], [-0.4, -0.38], [0.3, -0.36], [1, 0], [0.3, 0.3], [-0.4, 0.34]];
    washShape(shape.map(([a, b]) => [x + (a * c - b * s) * size, y + (a * s + b * c) * size]), color);
  }

  // A dab of paint: a lopsided blob, longer along angle.
  function fleck(color, x, y, size, angle, k) {
    const c = Math.cos(angle), s = Math.sin(angle), pts = [];
    for (let n = 0; n < 9; n++) {
      const turn = n / 9 * Math.PI * 2, r = size * (0.7 + rnd(k, n + 5) * 0.6);
      const a = Math.cos(turn) * r * 1.2, b = Math.sin(turn) * r * 0.9;
      pts.push([x + a * c - b * s, y + a * s + b * c]);
    }
    washShape(pts, color);
  }

  function draw(p, pal, scene, t, view) {
    p.randomSeed(7);
    DRAW[scene](pal, t, view);
  }

  AR.emotion = { PLAN, draw };
})();
