// The tone of the reader's own book, and the mood of each paragraph. The voice and the focus music use them.
// The server finds them (api/tone.js), once: they are kept in this browser.
// Uses: window.STORY, AR.settings, AR.save, AR.books, AR.translate, AR.reader, AR.pageHooks, AR.$.
// Adds: AR.tone = { book() -> Promise<tone>, mood(para) -> Promise<mood>, now() -> { book, mood } | null (what is known of the open page) }.
window.AR = window.AR || {};
(() => {
  const NAMES = { calm: "Calm", warm: "Warm", funny: "Funny", adventure: "Adventure", mystery: "Mystery", sad: "Sad", serious: "Serious", devotional: "Devotional" };
  const PARTS = 8, PART_CHARS = 700, MOODS_AT_ONCE = 12, MOOD_CHARS = 400;
  const { books, settings } = AR;
  const source = window.STORY.paragraphs;
  const moods = books.own ? books.kept("moods") : {};   // paragraph number -> mood
  const asked = {};       // paragraph number -> promise, while it is being found
  let asking = null;      // the promise for the book's tone

  const ask = async (body) => (await AR.translate.ask("/api/tone", body)).json();

  function show() {
    AR.$("toneRow").hidden = !(books.own && books.entry.tone);
    if (books.own) AR.$("toneName").textContent = NAMES[books.entry.tone] || "";
  }

  // Parts from all over the book, so one sad chapter does not decide.
  function parts() {
    const all = source.join("\n"), step = Math.max(PART_CHARS, all.length / PARTS);
    return Array.from({ length: PARTS }, (_, k) => all.slice(Math.floor(k * step), Math.floor(k * step) + PART_CHARS)).filter((t) => t.trim());
  }

  async function book() {
    if (books.entry.tone) return books.entry.tone;
    asking = asking || ask({ texts: parts() }).finally(() => { asking = null; });
    const { tone } = await asking;
    if (!books.entry.tone) { books.entry.tone = tone; AR.save(); show(); }
    return books.entry.tone;
  }

  async function mood(p) {
    if (moods[p]) return moods[p];
    if (!asked[p]) {
      const list = [];
      for (let k = p; k < source.length && list.length < MOODS_AT_ONCE && !moods[k] && !asked[k]; k++) list.push(k);
      const work = (async () => {
        const answer = await ask({ book: await book(), texts: list.map((k) => source[k].slice(0, MOOD_CHARS)) });
        list.forEach((k, i) => { moods[k] = answer.moods[i]; });
        books.keep("moods", moods);   // no room: they are asked for again next time
      })().finally(() => list.forEach((k) => delete asked[k]));
      list.forEach((k) => { asked[k] = work; });
    }
    await asked[p];
    return moods[p];
  }

  function now() {
    const page = AR.reader.pages[AR.reader.index];
    if (!books.own || !books.entry.tone || !page) return null;
    return { book: books.entry.tone, mood: (page.type === "text" && moods[page.pieces[0].para]) || "calm" };
  }

  show();
  // Find the book's tone as soon as the book is open, so Listen starts faster. Without an access code it waits.
  if (books.own) AR.pageHooks.push(() => { if (settings.accessCode && !books.entry.tone && !asking) book().catch(() => {}); });

  AR.tone = { book, mood, now };
})();
