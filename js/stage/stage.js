// The stage: which scene is shown, Father Brown's walk, and a see-through p5.brush canvas on top.
//
// How it works:
// - The scenes and Father Brown are images (js/stage/layers.js). This file says which scene is shown, how far
//   its backdrop has panned and which pose he has; a walk runs on requestAnimationFrame.
// - The canvas only draws the scene's feeling (js/stage/emotion.js) and surprises, below the page text.
//   It stops drawing when nothing moves.
// - On the canvas the world is BOTTOM units high and fills the stage; Father Brown stands at x = 300, y = GROUND.
//
// Uses: AR.WORLD, AR.TURN_MS, AR.panFor, AR.paletteFor, AR.layers, AR.emotion, AR.surpriseArt, the global `brush`.
// Adds: window.Stage = { walk, standAt, setScene, prepare, isLoaded, setWaiting, setAmbient, surprise, setBedtime,
//   slow, fit, current, state, walkLog, walkCount (the last four are for tests) }.
window.AR = window.AR || {};
(() => {
  const { W: WORLD_W, BOTTOM, STEP, PAN_MAX } = AR.WORLD;
  const NEAR_PX = 110;   // how far the near strip moves on one page turn
  const WAIT_STEP_MS = 160;   // how long each pose lasts while he walks in place on the waiting screen
  const STEPS = ["walk-1", "walk-2", "walk-3", "walk-2"];   // left foot, passing, right foot, passing
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stageEl = document.getElementById("stage");

  const view = { scale: 1, top: 0, left: 0, offset: 0, pan: 0, textBottom: 0 };  // scale: pixels per world unit; top / left: world y / x at the top / left of the screen; offset: how far the world has scrolled; pan: how far the backdrop has moved (0..PAN_MAX); textBottom: world y of the bottom of the last text line
  let facing = 1;
  let walking = false;
  let walkFrom = 0, walkTo = 0, walkStart = 0, walkMs = 0, walkDone = null, walkTimer = 0;
  let panFrom = 0, panTo = 0;   // the backdrop pan walks along
  let curRun = -1;      // which run of pages with one scene we are in (see AR.panFor); the pan restarts at 0 in a new one
  let heldPan = null;   // while the new scene's images load, the old backdrop stays at this pan
  let fadePan = 0, fadeEnd = 0;   // the old scene keeps its own pan while it fades out, until fadeEnd
  let walkEntry = null; // the walkLog entry of the walk now running
  const walkLog = [];   // for tests: { to, start, end, cut } of the last 50 walks (times from performance.now())
  let scene = null;     // the scene on screen
  let pending = null;   // the scene we are waiting for
  let ambientOn = true;
  let slow = 1;         // bedtime: 1.6, so walks, fades and feelings take longer
  let waiting = false;  // the waiting screen shows
  let waitTimer = null; // his steps on the waiting screen
  let feelStart = 0;    // when the scene's feeling first started
  let surprise = null;  // F6: the one small surprise alive now, { kind, born, life }

  // ---------- the canvas ----------
  let p = null;         // the p5 sketch, once its canvas exists

  // The scene's feeling now: { t: 0..1, running }, or null when there is none. One that plays only once stays at t = 1.
  function feeling(now) {
    if (!p || !scene || !ambientOn || reduceMotion || waiting || shortScreen()) return null;
    if (document.body.dataset.view !== "read") return null;
    const { on, rest, once } = AR.emotion.PLAN[scene];
    const past = (now - feelStart) / slow;
    const at = once ? past : past % (on + rest);
    if (at >= on && !once) return null;
    return { t: Math.min(1, at / on), running: at < on };
  }

  // A phone on its side: the picture is hidden (css/reader.css), so there is no feeling or surprise either.
  const shortScreen = () => matchMedia("(max-height: 499px)").matches;

  function wake() { if (p && !p.isLooping()) p.loop(); }

  function measureWorld() {
    view.scale = p.height / BOTTOM;
    view.left = (WORLD_W - p.width / view.scale) / 2;
    measureText();
  }

  // The bottom of the last text line. offsetTop, because getBoundingClientRect would see the page in mid-flip.
  function measureText() {
    let low = 0;
    document.querySelectorAll("#page p, #page h1, #page button, #lastTime").forEach((el) => {
      if (!el.offsetHeight) return;
      let y = el.offsetHeight;
      for (let up = el; up && up !== stageEl.parentElement; up = up.offsetParent) y += up.offsetTop;
      low = Math.max(low, y);
    });
    view.textBottom = low / view.scale;
  }

  // A page shows its text once per turn, and the "Last time" strip comes and goes: measure then, and draw a frame that keeps clear of it.
  const textWatch = new MutationObserver(() => { if (p) { measureText(); wake(); } });
  textWatch.observe(document.getElementById("page"), { childList: true });
  textWatch.observe(document.getElementById("lastTime"), { attributeFilter: ["hidden"] });

  function draw() {
    p.clear();
    const now = performance.now();
    const feel = feeling(now);
    if (!surprise && !(feel && feel.running)) p.noLoop();   // this is the last frame until something moves again
    if (!feel && !surprise) return;
    const pal = AR.paletteFor(scene);
    p.push();
    p.translate(-p.width / 2, -p.height / 2);
    p.scale(view.scale);
    p.translate(-view.left, -view.top);
    if (feel) AR.emotion.draw(p, pal, scene, feel.t, view);
    if (surprise) {
      const t = (now - surprise.born) / surprise.life;
      if (t >= 1) surprise = null; else AR.surpriseArt.draw(p, pal, surprise.kind, t, view);
    }
    p.pop();
  }

  p5.disableFriendlyErrors = true; // no debug messages (they also try to download translations)
  // Started after the first paint: p5 loads fonts as it starts, which freezes a cold browser for half a second.
  const startCanvas = () => new p5((sketch) => {
    brush.instance(sketch);
    // p5.brush mixes its paint with white paper, which leaves white specks round every stroke on a see-through canvas.
    // So its shaders lay down the plain colour here, as see-through as the stroke is.
    const makeShader = sketch.createShader, EMPTY = "if(maskAlpha==0.0){outColor=source;return;}", PAPER = "vec3 bgColor=";
    let warned = false;
    sketch.createShader = (vert, frag) => {
      if (!warned && !(frag.includes(EMPTY) && frag.includes(PAPER))) {
        warned = true;
        console.warn("p5.brush has changed: strokes will have white specks (see js/stage/stage.js)");
      }
      return makeShader.call(sketch, vert, frag.replace(EMPTY, "if(maskAlpha==0.0)discard;")
        .replace(PAPER, "outColor=vec4(u_color*mixIntensity,mixIntensity);return;" + PAPER));
    };
    sketch.setup = () => {
      const r = stageEl.getBoundingClientRect();
      sketch.createCanvas(Math.max(10, r.width), Math.max(10, r.height), sketch.WEBGL).parent(stageEl);
      sketch.pixelDensity(1);   // painting at full retina size is too slow
      sketch.frameRate(30);
      brush.scaleBrushes(1);
      p = sketch;
      measureWorld();
    };
    sketch.draw = draw;
  });
  requestAnimationFrame(() => setTimeout(startCanvas));

  // Wake the canvas when the scene's feeling comes back after its rest.
  setInterval(() => {
    const feel = document.hidden ? null : feeling(performance.now());
    if (feel && feel.running) wake();
  }, 500);

  // ---------- scenes ----------
  const shownPan = () => heldPan === null ? view.pan : heldPan;
  const place = () => AR.layers.place(shownPan() / PAN_MAX, (view.offset / STEP) * NEAR_PX);

  function showScene(id) {
    pending = null;
    fadePan = shownPan(); heldPan = null;
    const ms = AR.TURN_MS * slow;
    fadeEnd = scene && !reduceMotion ? performance.now() + ms : 0;
    scene = id;
    feelStart = performance.now();
    wake();
    surprise = null;   // F6: a surprise never carries over into the next scene
    AR.layers.show(id, ms);
    place();
  }

  // Entering another run of pages (another scene). If its images are not loaded yet, the old scene
  // stays on screen at its own pan (heldPan). The new pan is set at once.
  function newRun(target) {
    if (pending && heldPan === null) heldPan = view.pan;
    view.pan = target.pan;
    curRun = target.run;
  }

  // ---------- the walk ----------
  function walkFrame() {
    const now = performance.now();
    if (walkEntry.start === null) walkEntry.start = now;
    const t = Math.min(1, (now - walkStart) / walkMs);
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    view.offset = walkFrom + (walkTo - walkFrom) * e;
    view.pan = panFrom + (panTo - panFrom) * e;
    place();
    if (t >= 1) { endWalk(false); return; }
    AR.layers.pose(STEPS[Math.floor(t * STEPS.length)], facing);
    walkTimer = requestAnimationFrame(walkFrame);
  }

  // A walk ends (or is cut by the next one): note the time and run its done callback.
  function endWalk(cut) {
    const now = performance.now();
    walking = false;
    cancelAnimationFrame(walkTimer);
    if (walkEntry.start === null) walkEntry.start = now;
    walkEntry.end = now;
    walkEntry.cut = cut;
    if (!cut) AR.layers.pose("stand", facing);
    const d = walkDone; walkDone = null;
    d && d();
  }

  // ---------- public controls ----------
  window.Stage = {
    // Walk to page toIndex. A walk still running is cut short (its done() runs now) and the new one starts from where he is.
    walk(toIndex, done) {
      if (reduceMotion) { window.Stage.standAt(toIndex); done && done(); return; }
      if (walking) endWalk(true);
      const target = AR.panFor(toIndex);
      if (target.run !== curRun) newRun(target);   // a new scene: its backdrop appears in place, no slide
      panFrom = view.pan; panTo = target.pan; walkMs = AR.TURN_MS * slow;
      window.Stage.walkCount++;
      walkFrom = view.offset; walkTo = toIndex * STEP;
      facing = Math.sign(walkTo - walkFrom) || facing;
      walkStart = performance.now(); walking = true; walkDone = done;
      walkEntry = { to: walkTo, start: null, end: null, cut: false };
      walkLog.push(walkEntry);
      if (walkLog.length > 50) walkLog.shift();
      place();
      walkTimer = requestAnimationFrame(walkFrame);
    },
    // Rest at page pageIndex: always view.offset === pageIndex * STEP.
    standAt(pageIndex) {
      if (walking) endWalk(true);
      const target = AR.panFor(pageIndex);
      if (target.run !== curRun) newRun(target);
      view.offset = pageIndex * STEP; view.pan = target.pan; facing = 1;
      AR.layers.pose("stand", facing);
      place();
    },
    slow() { return slow; },
    // platePan: the pan of the backdrop on screen; fadePan: the pan of the old backdrop while it fades (null when none);
    // holding: the old scene is held on screen while the new one's images load;
    // emotion: the scene whose feeling runs now, or null; looping: the canvas is drawing
    state() {
      const feel = feeling(performance.now());
      return { emotion: feel && feel.running ? scene : null, looping: !!p && p.isLooping(), offset: view.offset, pan: view.pan, walking, slow,
        platePan: shownPan(), fadePan: performance.now() < fadeEnd ? fadePan : null, holding: pending !== null };
    },
    walkCount: 0,   // for tests: how many walks were started (walkLog keeps only the last 50)
    walkLog,
    // The old scene stays until the new one's images have loaded, then fades.
    setScene(id) {
      pending = id === scene ? null : id;
      if (id === scene) { heldPan = null; return; }
      if (AR.layers.isLoaded(id)) { showScene(id); return; }
      window.Stage.prepare(id, () => { if (pending === id) showScene(id); });
    },
    // Load a scene's images; done() runs once they are ready (or have failed).
    prepare(id, done) { AR.layers.load(id).then(done); },
    isLoaded(ids) { return ids.every(AR.layers.isLoaded); },
    current() { return scene; },
    // The waiting screen: scene id shows as far as it has loaded, and Father Brown walks in place.
    // The canvas draws nothing until the wait is over; the scene's feeling starts then.
    setWaiting(on, id) {
      waiting = on;
      clearInterval(waitTimer);
      AR.layers.pose("stand", 1);
      if (on) showScene(id);
      else { feelStart = performance.now(); wake(); }
      if (!on || reduceMotion) return;
      let n = 0;
      AR.layers.pose(STEPS[0], 1);
      waitTimer = setInterval(() => AR.layers.pose(STEPS[++n % STEPS.length], 1), WAIT_STEP_MS * slow);
    },
    setAmbient(on) { ambientOn = on; if (!on) surprise = null; wake(); },
    // F6: start one small surprise (fox, lamp, flock, star, moth, wisp). false if it would not show: ambient off, reduced motion, busy, or no lamp here.
    surprise(kind) {
      if (!p || !ambientOn || reduceMotion || waiting || shortScreen() || surprise || !AR.surpriseArt.LIFE[kind]) return false;
      if (kind === "lamp" && AR.paletteFor(pending || scene).lampOp <= 0.05) return false;
      surprise = { kind, born: performance.now(), life: AR.surpriseArt.LIFE[kind] * slow };
      wake();
      return true;
    },
    // Bedtime: slower walks, fades and feelings. A feeling goes on from where it is.
    setBedtime(on) {
      const was = slow, now = performance.now();
      slow = on ? 1.6 : 1;
      feelStart = now - (now - feelStart) * slow / was;
    },
    // Make the canvas fit the stage again (the images follow the stage by themselves).
    fit() {
      const r = stageEl.getBoundingClientRect();
      if (!p || !r.width || !r.height) return;
      if (Math.round(r.width) !== p.width || Math.round(r.height) !== p.height) p.resizeCanvas(r.width, r.height);
      measureWorld();
      wake();   // a resized canvas is empty
    },
  };
})();
