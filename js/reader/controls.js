// Controls: tap, swipe, keys, slider, bookmark button, and re-fitting when the window is resized.
// Uses: AR.reader, AR.goTo, AR.next, AR.prev, AR.nextScene, AR.prevScene, AR.showView, AR.openReader, AR.settings, AR.save, AR.$.
// Adds: nothing (only event listeners, each registered once).
window.AR = window.AR || {};
(() => {
  const $ = AR.$;
  const pageBox = $("pageBox"), slider = $("slider"), markBtn = $("markBtn"), fontMenu = $("fontMenu");

  pageBox.addEventListener("click", (e) => {
    const act = e.target.closest("[data-act]");
    if (act) {
      if (act.dataset.act === "next-scene") AR.nextScene();
      if (act.dataset.act === "stop") AR.showView("library");
      return;
    }
    if (getSelection().toString()) return;
    if (!fontMenu.hidden) { fontMenu.hidden = true; return; }
    const r = pageBox.getBoundingClientRect();
    if (e.clientX - r.left < r.width / 3) AR.prev(); else AR.next();
  });

  // Swipe sideways to turn a page; swipe up or down to move between scenes.
  let touchStart = null;
  pageBox.addEventListener("touchstart", (e) => {
    touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  pageBox.addEventListener("touchend", (e) => {
    if (!touchStart) return;
    const dx = e.changedTouches[0].clientX - touchStart.x;
    const dy = e.changedTouches[0].clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 50) { e.preventDefault(); dy < 0 ? AR.nextScene() : AR.prevScene(); }
    else if (Math.abs(dx) > 40) { e.preventDefault(); dx < 0 ? AR.next() : AR.prev(); }
  });

  addEventListener("keydown", (e) => {
    if (["INPUT", "SELECT"].includes(e.target.tagName)) return;
    if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); AR.next(); }
    if (e.key === "ArrowDown") { e.preventDefault(); AR.nextScene(); }
    if (e.key === "ArrowUp") { e.preventDefault(); AR.prevScene(); }
    if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); AR.prev(); }
  });

  slider.addEventListener("input", () => AR.goTo(Number(slider.value) - 1, true));

  markBtn.addEventListener("click", () => {
    const s = AR.settings, here = AR.marksOn(AR.reader.index);
    s.marks = here.length ? s.marks.filter((m) => !here.includes(m)) : [...s.marks, AR.reader.pages[AR.reader.index].word];
    markBtn.setAttribute("aria-pressed", String(!here.length));
    AR.save();
  });

  let resizeTimer = null;
  addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (document.body.dataset.view === "read") AR.openReader(); }, 200);
  });
})();
