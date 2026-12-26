// Start-up: apply the saved settings, then open the library (or the story on the very first visit).
// Uses: AR.settings, AR.save, AR.books, AR.language, AR.menu, AR.bedtime, AR.showView.
// Adds: nothing.
window.AR = window.AR || {};
(() => {
  const settings = AR.settings;
  const moved = AR.language.restorePlace() || AR.books.justOpened;
  AR.menu.setFontSize(settings.fontSize);
  AR.menu.setDark(settings.dark);
  AR.menu.setAmbient(settings.ambient);
  AR.bedtime.apply();
  // The very first time, skip the library and the cover: start inside the story, at scene 1.
  // After that, open on the library. A new language or another book opens at its own place.
  const firstVisit = !settings.started;
  if (firstVisit) { settings.started = true; settings.word = 0; AR.save(); }
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => AR.showView(firstVisit || moved ? "read" : "library"));
})();
