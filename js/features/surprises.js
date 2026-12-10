// F6 small surprises: now and then a short painted moment on the stage (a flock, a fox, a lamp flicker, a star, a moth, a mist curl).
// One every 6 to 8 text pages (10 to 12 at bedtime), the kind comes from the scene mood.
// Uses: AR.pageHooks, AR.reader.pages, AR.root.dataset.bedtime, window.Stage.surprise.
// Adds: AR.surprises = { GAP, MOOD, plan(pages, rand, gap, after, here), replan(), shown }.
window.AR = window.AR || {};
(() => {
  // Which surprise fits which scene mood. Every scene has one (room has no lamp, so a moth; memory gets a mist curl).
  const MOOD = { seafront: "flock", wind: "flock", twilight: "fox", room: "moth", dark: "fox", idea: "star", release: "lamp", memory: "wisp" };

  // Owner rule (T-016): a surprise every gap[0]..gap[1] text pages, the kind comes from the scene mood.
  // { pageIndex: kind }. Count text pages in order; the first surprise comes gap[0]..gap[1] text pages in, each
  // next one gap[0]..gap[1] after the last. Hook pages never get one.
  // Counting starts after page `after`; nothing is planned up to page `here`.
  function plan(pages, rand, gap, after = -1, here = after) {
    const text = [];
    pages.forEach((pg, i) => { if (pg.type === "text" && i > after) text.push(i); });
    const passed = text.filter((i) => i <= here).length;
    const out = {};
    let n = 0;
    while (true) {
      n = Math.max(passed + 1, n + gap[0] + Math.floor(rand() * (gap[1] - gap[0] + 1)));
      if (n > text.length) break;
      out[text[n - 1]] = MOOD[pages[text[n - 1]].scene.scene];
    }
    return out;
  }

  const GAP = { day: [6, 8], bed: [10, 12] };
  let current = {};
  const shown = [];

  // Plan the pages ahead, counting from the last surprise seen on the way here (or from this page).
  function replan() {
    const { pages, index } = AR.reader;
    const seen = shown.map((s) => s.page).filter((i) => i <= index);
    const after = seen.length ? Math.max(...seen) : index;
    current = plan(pages, Math.random, AR.root.dataset.bedtime === "on" ? GAP.bed : GAP.day, after, index);
  }

  // Bedtime turned on or off while reading: the rhythm changes for the pages ahead (B-011).
  new MutationObserver((list) => {
    if (AR.reader.index >= 0 && list[0].oldValue !== AR.root.dataset.bedtime) replan();
  }).observe(AR.root, { attributeFilter: ["data-bedtime"], attributeOldValue: true });

  AR.pageHooks.push((i, old, animate) => {
    if (old === -1) replan();
    if (!animate || i !== old + 1 || !current[i]) return;
    if (shown.some((s) => s.page === i)) return;
    if (window.Stage.surprise(current[i])) shown.push({ page: i, ep: AR.reader.pages[i].ep, kind: current[i] });
  });

  AR.surprises = { GAP, MOOD, plan, replan, shown };
})();
