// The voice for the reader's own books: a paragraph is read in pieces, made by the server (api/speak.js) when they are needed.
// Pieces already made are kept in this browser, so hearing them again costs nothing.
// Uses: AR.settings, AR.translate, AR.language.
// Adds: AR.speech = { clip(para, at) -> Promise<{ para, a, b, blob } | null>, forget(bookId) }.
//   A clip speaks the part of the paragraph from share a to share b (0 to 1); null = nothing more to say in this paragraph.
window.AR = window.AR || {};
(() => {
  const STORE = "ambient-voice";
  const PIECE_CHARS = 300;   // short sentences are read together up to this length
  const LONGEST = 900;       // a sentence longer than this is cut between words
  const waiting = {};        // address -> promise, so nothing is made twice

  // Whole sentences, joined while they are short: [{ a, b, text }]
  function piecesOf(text) {
    const out = [];
    let piece = "", sentence = "", at = 0;
    const finish = (part) => { if (part) { out.push({ a: at / text.length, b: (at + part.length) / text.length, text: part }); at += part.length; } };
    const words = text.split(/(?<= )/);   // the space stays with its word
    words.forEach((word, i) => {
      if ((sentence + word).length > LONGEST) { finish(piece); finish(sentence); piece = sentence = ""; }
      sentence += word;
      if (/[.!?।]["'’”)]* ?$/.test(word) || i === words.length - 1) {
        if ((piece + sentence).length > PIECE_CHARS) { finish(piece); piece = ""; }
        piece += sentence;
        sentence = "";
      }
    });
    finish(piece);
    if (out.length) out[out.length - 1].b = 1;
    return out.filter((x) => /[\p{L}\p{N}]/u.test(x.text));
  }

  async function sound(address, lang, text) {
    const store = window.caches ? await caches.open(STORE) : null;
    const kept = store && await store.match(address);
    if (kept) return kept.blob();
    const reply = await AR.translate.ask("/api/speak", { lang, text: text.trim() });
    const blob = await reply.blob();
    if (store) await store.put(address, new Response(blob)).catch(() => {});   // no room: it is made again next time
    return blob;
  }

  async function clip(para, at) {
    const lang = AR.language.voice;
    const pieces = piecesOf(await AR.translate.get(para, lang));
    const piece = pieces.find((x) => x.b > at + 1e-6);
    if (!piece) return null;
    const address = `/voice/${AR.settings.book}/${lang}/${para}-${Math.round(piece.a * 1e6)}`;
    if (!waiting[address]) waiting[address] = sound(address, lang, piece.text).finally(() => delete waiting[address]);
    return { para, a: piece.a, b: piece.b, blob: await waiting[address] };
  }

  async function forget(bookId) {
    if (!window.caches) return;
    const store = await caches.open(STORE);
    for (const request of await store.keys()) if (new URL(request.url).pathname.startsWith(`/voice/${bookId}/`)) await store.delete(request);
  }

  AR.speech = { clip, forget };
})();
