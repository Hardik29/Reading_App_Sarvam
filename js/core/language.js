// The story's language. English is in data/story.js; the others are in data/story.<code>.js (made by tools/translate_story.py).
// The voice times are in data/voice.js and data/voice.<code>.js (made by tools/make_voice.py).
// The reader's own books (js/core/books.js) are translated and read aloud by the server, a piece at a time (js/features/translate.js, speech.js).
// Uses: window.STORY, AR.settings, AR.save, AR.books, AR.$.
// Adds: AR.language = { code, voice, original, toPlace(word), toWord(place), change({ lang, voice }), restorePlace() }, window.TRANSLATION (when it is not English), window.VOICE.
window.AR = window.AR || {};
(() => {
  const LANGUAGES = { en: "English", hi: "हिन्दी" };
  const OWN_LANGUAGES = { ...LANGUAGES, bn: "বাংলা", mr: "मराठी", ta: "தமிழ்", te: "తెలుగు", kn: "ಕನ್ನಡ", pa: "ਪੰਜਾਬੀ", or: "ଓଡ଼ିଆ" };   // the same list is in api/_sarvam.js
  const settings = AR.settings, own = AR.books.own;
  const choice = own ? AR.books.entry : settings;   // where the reader's choice is kept: { lang, voice }
  const languages = own ? OWN_LANGUAGES : LANGUAGES;
  const original = own ? guessLanguage(window.STORY.paragraphs) : "en";   // "" = not known
  const known = (x, other) => (languages[x] ? x : other);
  const code = known(choice.lang, original);                // the text's language
  const voice = known(choice.voice || code, own ? "" : "en");   // the language Listen speaks, "" = no voice

  function guessLanguage(paragraphs) {
    if (window.STORY.lang === "hi" && paragraphs.slice(0, 200).join(" ").split(/\s/).filter((w) => /^(आहे|आणि|होता|नाही)[.,]?$/.test(w)).length > 5) return "mr";
    if (window.STORY.lang) return window.STORY.lang;   // found from its letters when the book was added
    const words = paragraphs.slice(0, 200).join(" ").toLowerCase().split(/\s+/);
    return words.filter((w) => w === "the" || w === "and" || w === "of").length > words.length * 0.05 ? "en" : "";
  }

  if (own && code !== original) {
    const done = AR.books.translation(code), { title, author, book, paragraphs, timeline } = window.STORY;
    window.TRANSLATION = { head: [title, author, book], labels: timeline.map((t) => t.label), paragraphs: paragraphs.map((p, i) => done[i] || p) };
  }

  // Written into the page here, so the story is ready before the next script starts.
  const nameOf = (what, lang) => (lang === "en" ? `${what}.js` : `${what}.${lang}.js`);
  const files = [];
  if (!own && code !== "en") files.push(nameOf("story", code));
  if (!own) files.push(nameOf("voice", voice));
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
    return start + Math.floor(share * AR.words[para].length + 1e-6);
  }

  // The page is loaded again with the new text or voice. The places wait in the settings until then.
  function change(to) {
    settings.moving = { word: toPlace(settings.word), marks: settings.marks.map(toPlace) };
    Object.assign(choice, to);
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
  const names = Object.entries(languages);
  fill("langSelect", own ? [["", "As written"], ...names.filter(([x]) => x !== original)] : names, own && code === original ? "" : code, (lang) => change({ lang }));
  fill("voiceSelect", [["", "Same as text"], ...names], known(choice.voice, ""), (to) => change({ voice: to }));

  AR.language = { code, voice, original, toPlace, toWord, change, restorePlace };
})();
