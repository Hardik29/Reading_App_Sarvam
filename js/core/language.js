// The story's language. English is in data/story.js; the others are in data/story.<code>.js (made by tools/translate_story.py).
// The voice times are in data/voice.js and data/voice.<code>.js (made by tools/make_voice.py).
// The reader's own books (js/core/books.js) come in one language and have no voice.
// Uses: window.STORY, AR.settings, AR.save, AR.books, AR.$.
// Adds: AR.language = { code, voice, change({ lang, voice }), restorePlace() }, window.TRANSLATION (when it is not English), window.VOICE.
window.AR = window.AR || {};
(() => {
  const LANGUAGES = { en: "English", hi: "हिन्दी" };
  const settings = AR.settings;
  const known = (x) => (LANGUAGES[x] ? x : "en");
  const code = AR.books.own ? window.STORY.lang : known(settings.lang);   // the text's language
  const voice = AR.books.own ? "" : known(settings.voice || code);        // the language Listen speaks, "" = no voice

  // Written into the page here, so the story is ready before the next script starts.
  const nameOf = (what, lang) => (lang === "en" ? `${what}.js` : `${what}.${lang}.js`);
  const files = [];
  if (!AR.books.own && code !== "en") files.push(nameOf("story", code));
  if (voice) files.push(nameOf("voice", voice));
  files.forEach((file) => document.write(`<script src="data/${file}"><\/script>`));
  ["page", "measure", "lastTime", "loadLine", "barTitle", "barSub", "cardTitle", "prepTitle"].forEach((id) => { AR.$(id).lang = code; });

  // A place is a word number, and every language has other words. So keep it as [paragraph, share of the paragraph].
  function toPlace(word) {
    if (word < 0 || word >= AR.totalWords) return [word < 0 ? -1 : AR.words.length, 0];
    let para = 0;
    while (word >= AR.words[para].length) word -= AR.words[para++].length;
    return [para, word / AR.words[para].length];
  }
  function toWord([para, share]) {
    if (para < 0) return -1;
    if (para >= AR.words.length) return AR.totalWords;
    const start = AR.words.slice(0, para).reduce((n, w) => n + w.length, 0);
    return start + Math.floor(share * AR.words[para].length);
  }

  // The page is loaded again with the new text or voice. The places wait in the settings until then.
  function change(to) {
    settings.moving = { word: toPlace(settings.word), marks: settings.marks.map(toPlace) };
    Object.assign(settings, to);
    AR.save();
    location.reload();
  }

  // After the reload: put the places back. Returns true when the text or the voice was just changed.
  function restorePlace() {
    if (!settings.moving) return false;
    settings.word = toWord(settings.moving.word);
    settings.marks = settings.moving.marks.map(toWord);
    delete settings.moving;
    AR.save();
    return true;
  }

  function fill(id, options, chosen, onChange) {
    const select = AR.$(id);
    options.forEach(([value, name]) => select.add(new Option(name, value, false, value === chosen)));
    select.addEventListener("change", () => onChange(select.value));
  }
  const names = Object.entries(LANGUAGES);
  fill("langSelect", names, code, (lang) => change({ lang }));
  fill("voiceSelect", [["", "Same as text"], ...names], LANGUAGES[settings.voice] ? settings.voice : "", (to) => change({ voice: to }));
  AR.$("langRow").hidden = AR.$("voiceRow").hidden = AR.books.own;

  AR.language = { code, voice, change, restorePlace };
})();
