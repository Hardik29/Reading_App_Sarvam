// The scene images: one layer per scene (sky colours, backdrop, near strip) with Father Brown in front.
// They are plain page elements inside #stage; the p5.brush canvas (js/stage/stage.js) lies on top of them.
// A scene whose images are missing shows its sky colours only.
// Uses: css/reader.css (sizes), css/scenes.css (sky colours), img/.
// Adds: AR.layers = { load(id) -> Promise<boolean>, isLoaded(id), show(id, fadeMs), place(panShare, offsetPx), pose(name, facing),
//   point(fx, fy) -> { x, y } }.
window.AR = window.AR || {};
(() => {
  const NEAR = { idea: "dark-near", release: "room-near" };   // these two share a strip with another scene
  const POSES = ["stand", "walk-1", "walk-2", "walk-3"];
  const LOAD_MS = 8000;       // give up on a scene's images after this long
  const NEAR_SHARE = 0.13;    // the strip's height as a share of the stage
  const ROOMS = ["room", "dark", "idea", "release"];   // indoor scenes: drawn smaller, so the furniture fits Father Brown
  const ROOM_SIZE = 0.46;     // a room's height as a share of the stage
  const ROOM_NEAR = 0.09;     // ... and its floor strip's
  const ROOM_RISE = 0.05;     // ... and how far the room stands above the stage's foot; the strip covers the gap
  const stageEl = document.getElementById("stage");

  function add(parent, tag, className) {
    const el = document.createElement(tag);
    el.className = className;
    parent.appendChild(el);
    return el;
  }

  const scenesEl = add(stageEl, "div", "");
  scenesEl.id = "scenes";
  const brownEl = add(stageEl, "div", "");
  brownEl.id = "brown";
  const men = POSES.map((name) => {
    const img = add(brownEl, "img", name === "stand" ? "on" : "");
    img.src = `img/brown-${name}.webp`;
    img.alt = "";
    img.dataset.pose = name;
    return img;
  });

  const layers = {};   // scene id -> { el, back, near, nearRatio }; back exists once load() is called, near once loaded
  const loads = {};    // scene id -> the promise from load()
  const loaded = {};   // scene id -> true once load() has finished (well or badly)
  let onStage = [];    // the scenes now on the stage, bottom first
  let current = null;
  let panShare = 0, offset = 0;
  let frame = null;    // where the current backdrop lies on the stage, in px: { left, top, w, h }; null without an image
  let fadeTimer = null;
  let stageW = 0, stageH = 0;   // the stage's size in px (0 while it is hidden)

  function layerFor(id) {
    if (!layers[id]) {
      const el = document.createElement("div");
      el.className = "scene-layer scene-probe";   // .scene-probe + data-scene give it that scene's colours
      el.dataset.scene = id;
      layers[id] = { el };
    }
    return layers[id];
  }

  function newImage(name) {
    const img = new Image();
    img.src = `img/${name}.webp`;
    return img;
  }

  // Get a scene's images ready. The backdrop goes in at once, so the waiting screen shows it as it comes in.
  // Never fails: gives false when they are missing or too slow.
  function load(id) {
    if (!loads[id]) {
      const layer = layerFor(id);
      const back = layer.back = newImage(id), near = newImage(NEAR[id] || id + "-near");
      back.alt = "";
      back.className = "back";
      layer.el.appendChild(back);
      place(panShare, offset);
      let timer;
      const tooLong = new Promise((_, fail) => { timer = setTimeout(fail, LOAD_MS); });
      const images = Promise.all([back.decode(), near.decode()]);   // fails when a file is missing
      loads[id] = Promise.race([images, tooLong]).then(() => {
        layer.near = add(layer.el, "div", "near");
        layer.near.style.backgroundImage = `url("${near.src}")`;
        layer.nearRatio = near.naturalWidth / near.naturalHeight;
        return true;
      }).catch(() => {
        back.remove();
        layer.back = null;
        return false;
      }).then((ok) => { clearTimeout(timer); loaded[id] = true; place(panShare, offset); return ok; });
    }
    return loads[id];
  }

  // Cross-fade to a scene. Going back to a scene that is still fading out fades the ones above it away instead.
  function show(id, fadeMs) {
    if (!onStage.includes(id)) {
      const el = layerFor(id).el;
      if (!onStage.length) fadeMs = 0;
      el.style.transition = "none";
      el.style.opacity = 0;
      scenesEl.appendChild(el);
      void el.offsetWidth;   // start the fade from 0
      onStage.push(id);
    }
    current = id;
    const top = onStage.indexOf(id);
    onStage.forEach((s, i) => {
      layers[s].el.style.transition = `opacity ${fadeMs}ms linear`;
      layers[s].el.style.opacity = i <= top ? 1 : 0;
    });
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => {
      onStage.forEach((s) => { if (s !== id) layers[s].el.remove(); });
      onStage = [id];
    }, fadeMs);
    place(panShare, offset);
  }

  // Put the current scene in place: the backdrop panShare (0..1) of the way along, the strip moved by offsetPx.
  // A scene that is fading out keeps the place it had.
  function place(pan, offsetPx) {
    panShare = pan;
    offset = offsetPx;
    frame = null;
    const layer = layers[current];
    if (!layer || !layer.back || !stageW) return;
    const w = stageW, h = stageH;
    const room = ROOMS.includes(current);
    const backH = Math.max(h * (room ? ROOM_SIZE : 1), (w * 9) / 16), backW = (backH * 16) / 9;
    layer.back.style.width = backW + "px";
    layer.back.style.height = backH + "px";
    const left = -(backW - w) * panShare, bottom = room ? h * ROOM_RISE : 0;
    layer.back.style.bottom = bottom + "px";
    layer.back.style.transform = `translateX(${left}px)`;
    frame = { left, top: h - bottom - backH, w: backW, h: backH };
    if (!layer.near) return;
    const nearH = h * (room ? ROOM_NEAR : NEAR_SHARE);
    layer.near.style.height = nearH + "px";
    const tile = nearH * layer.nearRatio;   // the strip repeats, so it only ever moves by part of one tile
    layer.near.style.width = w + tile + "px";
    layer.near.style.transform = `translateX(${-(offset % tile)}px)`;
  }

  // Where a spot of the current backdrop (fractions of its width and height) is on the stage, in px; null without an image.
  function point(fx, fy) {
    return frame && { x: frame.left + frame.w * fx, y: frame.top + frame.h * fy };
  }

  // Father Brown: name = stand | walk-1 | walk-2 | walk-3, facing = 1 (right) | -1 (left).
  function pose(name, facing) {
    men.forEach((img) => img.classList.toggle("on", img.dataset.pose === name));
    brownEl.classList.toggle("back", facing < 0);
  }

  new ResizeObserver(() => {
    stageW = stageEl.clientWidth;
    stageH = stageEl.clientHeight;
    place(panShare, offset);
  }).observe(stageEl);

  AR.layers = { load, isLoaded: (id) => !!loaded[id], show, place, pose, point };
})();
