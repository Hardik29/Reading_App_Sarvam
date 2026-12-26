// Which book is open: the story that comes with the app, or one of the reader's own (kept in this browser only).
// Uses: window.STORY, AR.settings, AR.save.
// Adds: AR.books = { own, entry, justOpened, list(), open(id), add(book), remove(id), kept(name), keep(name, texts) }.
//   entry = this book in the settings: { id, title, author, lang, voice, tone }; lang "" = as written, voice "" = the same as the text.
//   Puts the reader's own book in window.STORY.
window.AR = window.AR || {};
(() => {
  const settings = AR.settings;
  const FIRST = { id: "", title: "The Wisdom of Father Brown", author: window.STORY.author };   // the book that comes with the app
  const keyOf = (id) => "ambient-book-" + id;

  if (settings.book) {
    const saved = localStorage.getItem(keyOf(settings.book));
    if (saved) window.STORY = JSON.parse(saved);
    else { usePlace(""); AR.save(); }   // its text is gone
  }
  const justOpened = settings.opening === true;
  delete settings.opening;

  // Every book has its own place and bookmarks: put this book's away, take the other's out.
  function usePlace(id) {
    settings.places[settings.book] = { word: settings.word, marks: settings.marks };
    const place = settings.places[id] || { word: 0, marks: [] };
    settings.word = place.word;
    settings.marks = place.marks;
    settings.book = id;
  }

  function open(id) {
    usePlace(id);
    settings.opening = true;
    AR.save();
    location.reload();
  }

  // book = { title, author, paragraphs, timeline, ... } from js/features/add-book.js. Throws when the browser has no room.
  function add(book) {
    const id = String(Date.now());
    localStorage.setItem(keyOf(id), JSON.stringify(book));
    settings.books.push({ id, title: book.title, author: book.author });
    AR.save();
    return id;
  }

  function remove(id) {
    Object.keys(localStorage).filter((k) => k.startsWith(keyOf(id))).forEach((k) => localStorage.removeItem(k));   // the book and all that was made for it
    settings.books = settings.books.filter((b) => b.id !== id);
    delete settings.places[id];
    AR.save();
  }

  // What the server made for the open book, { paragraph number: text }: a translation (name = the language) or the moods (name = "moods").
  const kept = (name) => JSON.parse(localStorage.getItem(keyOf(settings.book) + "-" + name) || "{}");
  function keep(name, texts) {
    try { localStorage.setItem(keyOf(settings.book) + "-" + name, JSON.stringify(texts)); return true; } catch (e) { return false; }
  }

  const entry = settings.books.find((b) => b.id === settings.book);
  AR.books = { own: settings.book !== "", entry, kept, keep, justOpened, list: () => [FIRST, ...settings.books], open, add, remove };
})();
