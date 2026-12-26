// The story's language. English is in data/story.js; the others are in data/story.<code>.js (made by tools/translate_story.py).
// The voice times are in data/voice.js and data/voice.<code>.js (made by tools/make_voice.py).
// Uses: window.STORY, AR.settings, AR.save, AR.$.
// Adds: AR.language = { code, change(code), restorePlace() }, window.TRANSLATION (when it is not English), window.VOICE.
window.AR = window.AR || {};
(() => {
  const LANGUAGES = { en: "English", hi: "हिन्दी" };
  const settings = AR.settings;
  const code = LANGUAGES[settings.lang] ? settings.lang : "en";

  // Written into the page here, so the story is ready before the next script starts.
  const files = code === "en" ? ["voice.js"] : [`story.${code}.js`, `voice.${code}.js`];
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

  // The page is loaded again in the new language. The places wait in the settings until then.
  function change(to) {
    settings.moving = { word: toPlace(settings.word), marks: settings.marks.map(toPlace) };
    settings.lang = to;
    AR.save();
    location.reload();
  }

  // After the reload: put the places back. Returns true when the language was just changed.
  function restorePlace() {
    if (!settings.moving) return false;
    settings.word = toWord(settings.moving.word);
    settings.marks = settings.moving.marks.map(toWord);
    delete settings.moving;
    AR.save();
    return true;
  }

  const select = AR.$("langSelect");
  Object.entries(LANGUAGES).forEach(([value, name]) => select.add(new Option(name, value, false, value === code)));
  select.addEventListener("change", () => change(select.value));

  AR.language = { code, change, restorePlace };
})();
