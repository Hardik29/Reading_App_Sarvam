// Listen: the story is read aloud and the pages turn with the voice.
// The sound is made beforehand by tools/make_voice.py: audio/<paragraph>.mp3 (Hindi: audio/hi/), times in window.VOICE.
// For the reader's own books the sound comes in clips from js/features/speech.js, made while you listen.
// Uses: window.VOICE, AR.books, AR.speech, AR.translate, AR.language, AR.words, AR.reader, AR.goTo, AR.pageHooks, AR.$.
// Adds: AR.listen = { audio, timeOf(para, word) }.
window.AR = window.AR || {};
(() => {
  const HOOK_WAIT = 3000;   // ms on the page at the end of a scene
  const LEAD = 0.3;         // turn the page this many seconds before its first word
  const btn = AR.$("listenBtn");
  const { code, voice } = AR.language;
  const folder = voice === "en" ? "audio/" : `audio/${voice}/`;
  btn.hidden = !voice;
  const own = AR.books.own;
  const SILENCE = "data:audio/wav;base64,UklGRiUAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQEAAACA";
  let clip = null;          // own books: the clip that plays now, { para, a, b, blob, speed }
  let asked = 0;            // own books: counts the clips asked for, so a late one is dropped
  const audio = new Audio();
  let on = false, para = -1, waitTimer = null;
  let turning = false;      // true while the voice itself turns the page

  // Inside one spoken piece, time runs evenly over the letters.
  const letters = (p, from, to) => AR.words[p].slice(from, to).join(" ").length;

  const share = (p, word) => letters(p, 0, word) / letters(p, 0, AR.words[p].length);

  function timeOf(p, word) {
    if (own) return clip && clip.para === p ? audio.duration * (share(p, word) - clip.a) / (clip.b - clip.a) : NaN;
    const marks = window.VOICE[p];
    if (voice !== code) {   // the voice speaks other words than the page: go by the share of the paragraph
      return marks[marks.length - 1][1] * share(p, word);
    }
    const k = marks.findLastIndex((m) => m[0] <= word);
    if (k === marks.length - 1) return marks[k][1];
    const [w0, t0] = marks[k], [w1, t1] = marks[k + 1];
    return t0 + (t1 - t0) * letters(p, w0, word) / letters(p, w0, w1);
  }

  function setOn(value) {
    on = value;
    btn.setAttribute("aria-pressed", String(on));
    clearTimeout(waitTimer);
    if (!on) { audio.pause(); asked++; btn.removeAttribute("aria-busy"); }
  }

  // Own books: play paragraph p from the share `at` on. The clip may have to be made first.
  async function playClip(p, at) {
    const mine = ++asked;
    audio.pause();
    btn.setAttribute("aria-busy", "true");
    try {
      const next = await AR.speech.clip(p, at);
      if (mine !== asked) return;
      btn.removeAttribute("aria-busy");
      para = p;
      clip = next;
      if (!clip) { finished(); return; }   // nothing to say here, such as "* * *"
      URL.revokeObjectURL(audio.src);
      audio.defaultPlaybackRate = clip.speed;   // a new sound starts at this speed; the voice keeps its height
      audio.src = URL.createObjectURL(clip.blob);
      await new Promise((ready) => audio.addEventListener("loadedmetadata", ready, { once: true }));
      if (mine !== asked) return;
      audio.currentTime = Math.max(0, (at - clip.a) / (clip.b - clip.a)) * audio.duration;
      audio.play().catch((e) => { if (e.name !== "AbortError") setOn(false); });
      // have the next clip ready in time
      const more = clip.b < 1 ? [p, clip.b] : [p + 1, 0];
      if (more[0] < AR.words.length) AR.speech.clip(...more).catch(() => {});
    } catch (e) {
      if (mine === asked) { setOn(false); AR.translate.tell(e.message); }
    }
  }

  function play(p, word) {
    if (own) { playClip(p, share(p, word)); return; }
    if (p !== para) audio.src = folder + `${String(p).padStart(3, "0")}.mp3`;
    para = p;
    audio.currentTime = timeOf(p, word);
    audio.play().catch((e) => { if (e.name !== "AbortError") setOn(false); });   // AbortError: another page came first
  }

  function turnTo(i) {
    turning = true;
    AR.goTo(i, true, true);
    turning = false;
  }

  // Read from page i. The cover and the end of a scene have no words: wait there, then go on.
  function readFrom(i) {
    const page = AR.reader.pages[i];
    clearTimeout(waitTimer);
    if (page.type === "text") { play(page.pieces[0].para, page.pieces[0].from); return; }
    audio.pause();
    if (page.type === "end") { setOn(false); return; }
    waitTimer = setTimeout(() => { turnTo(i + 1); readFrom(i + 1); }, page.type === "cover" ? 0 : HOOK_WAIT);
  }

  // The page that holds the voice's place, or -1.
  const pageAt = (time) => AR.reader.pages.findIndex((pg) => pg.type === "text"
    && pg.pieces.some((x) => x.para === para && time >= timeOf(para, x.from) && time < timeOf(para, x.to)));

  setInterval(() => {
    if (!on || audio.paused || AR.reader.index < 0) return;
    const i = pageAt(audio.currentTime + LEAD);
    if (i >= 0 && i !== AR.reader.index) turnTo(i);
  }, 100);

  function finished() {
    if (!on) return;
    if (clip && clip.b < 1) { playClip(para, clip.b); return; }
    const { pages, index } = AR.reader;
    const here = pages[index].pieces;
    if (here && here[here.length - 1].para > para) { play(para + 1, 0); return; }   // the next paragraph is on this page too
    turnTo(index + 1);
    readFrom(index + 1);
  }
  audio.addEventListener("ended", () => { if (audio.src !== SILENCE) finished(); });
  audio.addEventListener("error", () => setOn(false));

  btn.addEventListener("click", () => {
    if (AR.reader.index < 0) return;   // the book is still opening
    setOn(!on);
    if (on && own) { audio.src = SILENCE; audio.play().catch(() => {}); }   // phones let the voice start later only if a sound starts with the tap
    if (on) readFrom(AR.reader.index);
  });

  // The reader turned the page: the voice goes there. (old = -1: the pages were only made again, so it reads on.)
  AR.pageHooks.push((i, old) => { if (on && !turning && old >= 0) readFrom(i); });

  new MutationObserver(() => { if (on && document.body.dataset.view !== "read") setOn(false); })
    .observe(document.body, { attributeFilter: ["data-view"] });

  AR.listen = { audio, timeOf };
})();
