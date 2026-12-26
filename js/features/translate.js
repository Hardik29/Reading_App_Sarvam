// The reader's own books in another language: the paragraphs around the open page are translated while you read.
// The work is done by the server (api/translate.js), which asks for an access code. What is translated stays in this browser.
// Uses: window.STORY, AR.settings, AR.save, AR.books, AR.language, AR.words, AR.story, AR.reader, AR.scenes, AR.openReader, AR.pageHooks, AR.$.
// Adds: AR.translate = { get(para, lang) -> Promise<text>, ask(path, body) -> Promise<Response>, tell(text) }.
window.AR = window.AR || {};
(() => {
  const AHEAD_WORDS = 700;    // about one scene
  const BATCH_CHARS = 1200;   // short paragraphs are sent together up to this length
  const BATCH_MAX = 8;
  const TOO_LONG = 5000;      // a paragraph longer than this stays as it is
  const { settings, books } = AR;
  const { code, original } = AR.language;
  const menu = AR.$("fontMenu"), pageEl = AR.$("page"), note = AR.$("aiNote"), codeInput = AR.$("codeInput");
  const source = window.STORY.paragraphs;
  const done = {};      // language -> { paragraph number: text }
  const asked = {};     // "language:paragraph" -> promise, while it is being translated
  let running = false, told = false;

  AR.$("codeRow").hidden = note.hidden = !books.own;
  codeInput.value = settings.accessCode || "";

  // Say something in the Aa menu, and open the menu.
  function tell(text) {
    note.textContent = text;
    menu.hidden = false;
  }

  async function ask(path, body) {
    if (!settings.accessCode) throw new Error("Type your access code to translate and listen.");
    let reply;
    try {
      reply = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: settings.accessCode, ...body }) });
    } catch (e) { throw new Error("The server cannot be reached."); }
    if (!reply.ok) throw new Error((await reply.json().catch(() => ({}))).error || `The server does not answer (${reply.status}).`);
    return reply;
  }

  const textsOf = (lang) => done[lang] || (done[lang] = books.translation(lang));

  // Translate paragraph p and the short ones after it.
  function batch(p, lang) {
    const texts = textsOf(lang), list = [];
    let chars = 0;
    for (let k = p; k < source.length && list.length < BATCH_MAX && !texts[k] && !asked[lang + ":" + k]; k++) {
      chars += source[k].length;
      if (list.length && chars > BATCH_CHARS) break;
      list.push(k);
    }
    const before = [p - 3, p - 2, p - 1].filter((k) => texts[k] && source[k].length < TOO_LONG).map((k) => [source[k], texts[k]]);
    const work = (async () => {
      const answer = await (await ask("/api/translate", { lang, before, texts: list.map((k) => source[k]) })).json();
      list.forEach((k, i) => { texts[k] = answer.texts[i]; });
      if (!books.saveTranslation(lang, texts)) tell("There is no room left to keep the translation. Remove one of your books.");
      if (lang === code) apply(list);
    })().finally(() => list.forEach((k) => delete asked[lang + ":" + k]));
    list.forEach((k) => { asked[lang + ":" + k] = work; });
    return work;
  }

  async function get(p, lang) {
    if (lang === original) return source[p];
    const texts = textsOf(lang);
    if (!texts[p] && (source[p].length > TOO_LONG || !/\p{L}/u.test(source[p]))) texts[p] = source[p];
    if (!texts[p]) await (asked[lang + ":" + p] || batch(p, lang));
    return texts[p];
  }

  // Put new paragraphs into the open book. The reader stays at the same place.
  function apply(list) {
    const { toPlace, toWord } = AR.language;
    const word = toPlace(settings.word), marks = settings.marks.map(toPlace), menuOpen = !menu.hidden;
    list.forEach((p) => { AR.words[p] = textsOf(code)[p].split(" "); });
    AR.totalWords = AR.words.reduce((n, w) => n + w.length, 0);
    settings.word = toWord(word);
    settings.marks = marks.map(toWord);
    AR.save();
    if (document.body.dataset.view !== "read" || AR.reader.index < 0) return;   // the pages are made when the book opens
    AR.openReader();
    menu.hidden = !menuOpen;
  }

  // The first paragraph on the open page, or -1.
  function here() {
    const page = AR.reader.pages[AR.reader.index];
    if (!page || page.type === "end") return -1;
    if (page.type === "text") return page.pieces[0].para;
    return page.type === "hook" ? AR.scenes[page.ep + 1].from : 0;
  }

  // The first paragraph from here on that is not translated yet, or -1.
  function missing() {
    let words = 0;
    for (let p = here(); p >= 0 && p < source.length && words < AHEAD_WORDS; p++) {
      if (!textsOf(code)[p]) return p;
      words += AR.words[p].length;
    }
    return -1;
  }

  // The page is pale while its own text is on the way.
  function showWaiting() {
    const page = AR.reader.pages[AR.reader.index];
    const waiting = running && page && page.type === "text" && page.pieces.some((x) => !textsOf(code)[x.para]);
    pageEl.setAttribute("aria-busy", String(Boolean(waiting)));
  }

  async function translateAhead() {
    if (running || code === original) { showWaiting(); return; }
    running = true;
    try {
      for (let p = missing(); p >= 0; p = missing()) {
        showWaiting();
        await get(p, code);
      }
      note.textContent = "";
    } catch (e) {
      if (told) note.textContent = e.message; else tell(e.message);   // open the menu once, not at every page
      told = true;
    }
    running = false;
    showWaiting();
  }

  if (books.own) {
    AR.pageHooks.push(() => setTimeout(translateAhead));
    codeInput.addEventListener("change", () => {
      settings.accessCode = codeInput.value.trim();
      AR.save();
      note.textContent = "";
      told = false;
      translateAhead();
    });
  }

  AR.translate = { get, ask, tell };
})();
