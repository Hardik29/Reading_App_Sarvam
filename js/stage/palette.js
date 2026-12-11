// Scene colours for the stage. Reads them from css/scenes.css (the [data-scene=...] rules)
// through a hidden .scene-probe element, so the palette lives in one place.
// Uses: nothing.
// Adds: AR.paletteFor(sceneId) -> colour object (cached).
window.AR = window.AR || {};
(() => {
  const probe = document.createElement("div");
  probe.className = "scene-probe";
  probe.hidden = true;
  document.body.appendChild(probe);

  const paletteCache = {};
  AR.paletteFor = function paletteFor(scene) {
    if (paletteCache[scene]) return paletteCache[scene];
    probe.dataset.scene = scene;
    const css = getComputedStyle(probe);
    const v = (name) => css.getPropertyValue(name).trim();
    const n = (name) => parseFloat(v(name)) || 0;
    const pal = {
      skyBottom: v("--sky-bottom"), disc: v("--disc"), cloud: v("--cloud"), sea: v("--sea"),
      win: v("--win"), figure: v("--figure"), tree: v("--tree"),
      lamp: v("--lamp"), lampOp: n("--lamp-op"),
      leaf: v("--leaf"), bird: v("--bird"),
    };
    paletteCache[scene] = pal;
    return pal;
  };
})();
