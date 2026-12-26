// Add your own book: a TXT or EPUB file becomes a story like the one in data/story.js. Nothing leaves this device.
// Uses: AR.books, AR.speech, AR.$.
// Adds: AR.addBook = { read(file) -> Promise<book> }; fills the list of other books in the library.
window.AR = window.AR || {};
(() => {
  const PICTURES = ["seafront", "memory", "wind", "twilight", "room", "dark", "idea", "release"];
  const PICTURE_WORDS = 2000;   // a new picture after about this many words, or at a chapter
  const CHAPTER_WORDS = 600;    // ... but not before this many
  const CHAPTER = /^(chapter|part|book|chapitre|kapitel|cap[ií]tulo|अध्याय|भाग|प्रकरण|অধ্যায়|அத்தியாயம்)(\s|$)/i;
  const SCRIPTS = { hi: /[\u0900-\u097f]/g, bn: /[\u0980-\u09ff]/g, pa: /[\u0a00-\u0a7f]/g, gu: /[\u0a80-\u0aff]/g, ta: /[\u0b80-\u0bff]/g,
    te: /[\u0c00-\u0c7f]/g, kn: /[\u0c80-\u0cff]/g, ml: /[\u0d00-\u0d7f]/g, ur: /[\u0600-\u06ff]/g };
  const NO_SPACES = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/g;   // Thai, Japanese, Chinese
  const oneLine = (text) => text.replace(/\s+/g, " ").trim();
  const bookQuotes = (text) => text.replace(/(^|[\s(\u2014\u2018-])"/g, "$1\u201c").replace(/"/g, "\u201d").replace(/(^|[\s(\u2014\u201c-])'/g, "$1\u2018").replace(/'/g, "\u2019");

  // ---------- TXT ----------
  function decode(bytes) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
    try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch (e) { return new TextDecoder("windows-1252").decode(bytes); }
  }

  function readText(bytes, fileName) {
    let text = decode(bytes).replace(/\r\n?/g, "\n");
    const line = (name) => (text.match(new RegExp(`^${name}: *(.+)$`, "m")) || [])[1];   // Project Gutenberg files say these at the top
    const title = line("Title"), author = line("Author");
    text = text.replace(/^[\s\S]*?\*\*\* ?START OF [^\n]*\n/, "").replace(/\*\*\* ?END OF [\s\S]*$/, "");
    // Paragraphs have an empty line between them. A file without empty lines has one paragraph on each line.
    const blocks = text.split(/\n\s*\n/);
    return { title: title || fileName.replace(/\.[^.]+$/, ""), author: author || "", paragraphs: blocks.length > 3 ? blocks : text.split("\n") };
  }

  // ---------- EPUB: a ZIP file with web pages inside ----------
  function unzip(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), files = {};
    let end = bytes.length - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error("This EPUB file is damaged.");
    let at = view.getUint32(end + 16, true);
    for (let n = view.getUint16(end + 10, true); n > 0; n--) {
      const nameLength = view.getUint16(at + 28, true);
      const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
      files[name] = { packed: view.getUint16(at + 10, true) !== 0, size: view.getUint32(at + 20, true), start: view.getUint32(at + 42, true) };
      at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    return async (name) => {
      const f = files[name];
      if (!f) throw new Error("This EPUB file is damaged.");
      const from = f.start + 30 + view.getUint16(f.start + 26, true) + view.getUint16(f.start + 28, true);
      const data = new Blob([bytes.subarray(from, from + f.size)]);
      return new Response(f.packed ? data.stream().pipeThrough(new DecompressionStream("deflate-raw")) : data).text();
    };
  }

  const BLOCKS = "p, h1, h2, h3, h4, h5, h6, li, blockquote, div, td, pre";
  async function readEpub(bytes, fileName) {
    const file = unzip(bytes);
    const xml = async (name, type = "application/xml") => new DOMParser().parseFromString(await file(name), type);
    const all = (doc, tag) => [...doc.getElementsByTagNameNS("*", tag)];
    const opfPath = all(await xml("META-INF/container.xml"), "rootfile")[0].getAttribute("full-path");
    const opf = await xml(opfPath);
    const first = (tag) => oneLine((all(opf, tag)[0] || {}).textContent || "");
    const items = Object.fromEntries(all(opf, "item").map((x) => [x.getAttribute("id"), x]));
    const paragraphs = [];
    for (const ref of all(opf, "itemref")) {
      const item = items[ref.getAttribute("idref")];
      if (!item || ref.getAttribute("linear") === "no" || (item.getAttribute("properties") || "").split(" ").includes("nav")) continue;
      const path = decodeURIComponent(new URL(item.getAttribute("href"), "http://x/" + opfPath).pathname.slice(1));
      const page = await xml(path, "text/html");
      page.querySelectorAll("script, style, nav, sup").forEach((x) => x.remove());
      page.querySelectorAll("br").forEach((x) => x.replaceWith(" "));
      page.querySelectorAll(BLOCKS).forEach((x) => { if (!x.querySelector(BLOCKS)) paragraphs.push(x.textContent); });
    }
    return { title: first("title") || fileName.replace(/\.[^.]+$/, ""), author: first("creator"), paragraphs };
  }

  // ---------- both ----------
  function guessLanguage(text) {
    const sample = text.slice(0, 20000), count = (re) => (sample.match(re) || []).length;
    if (count(NO_SPACES) > sample.length * 0.2) throw new Error("Books in Chinese, Japanese and Thai do not work yet.");
    return Object.keys(SCRIPTS).find((code) => count(SCRIPTS[code]) > sample.length * 0.3) || "";
  }

  async function read(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const zip = bytes[0] === 0x50 && bytes[1] === 0x4b;   // "PK"
    if (!zip && !/\.txt$/i.test(file.name)) throw new Error("Please choose a TXT or EPUB file.");
    const book = zip ? await readEpub(bytes, file.name) : readText(bytes, file.name);
    book.paragraphs = book.paragraphs.map((p) => bookQuotes(oneLine(p))).filter(Boolean);
    const lang = guessLanguage(book.paragraphs.join(" "));
    if (book.paragraphs.join(" ").split(" ").length < 20) throw new Error("No text was found in this file. It may be locked or hold only pictures.");

    let words = 0;
    const timeline = [];
    book.paragraphs.forEach((text, i) => {
      if (!i || words >= PICTURE_WORDS || (words >= CHAPTER_WORDS && text.length < 80 && CHAPTER.test(text))) {
        timeline.push({ from: i, scene: PICTURES[timeline.length % PICTURES.length], label: text.length < 80 ? text : book.title });
        words = 0;
      }
      words += text.split(" ").length;
    });
    return { ...book, book: book.title, own: true, lang, source: "From your own file", timeline };
  }

  // ---------- the library ----------
  const note = AR.$("addNote"), input = AR.$("addFile"), list = AR.$("otherBooks");

  input.addEventListener("change", async () => {
    const file = input.files[0];
    if (!file) return;
    note.textContent = "Opening " + file.name + " …";
    try {
      const book = await read(file);
      let id;
      try { id = AR.books.add(book); } catch (e) { throw new Error("There is no room for this book. Remove one of your books first."); }
      AR.books.open(id);
    } catch (e) {
      note.textContent = e.message;
    }
    input.value = "";   // so the same file can be chosen again
  });

  function showList() {
    list.innerHTML = "";
    AR.books.list().filter((b) => b.id !== AR.settings.book).forEach((b) => {
      const li = document.createElement("li");
      li.innerHTML = `<button class="other-open"><b></b><span></span></button>`;
      li.querySelector("b").textContent = b.title;
      li.querySelector("span").textContent = b.author;
      li.querySelector("button").addEventListener("click", () => AR.books.open(b.id));
      if (b.id) {
        const x = document.createElement("button");
        x.className = "other-remove";
        x.textContent = "Remove";
        x.setAttribute("aria-label", "Remove " + b.title);
        x.addEventListener("click", () => { if (confirm(`Remove “${b.title}” from this device?`)) { AR.books.remove(b.id); AR.speech.forget(b.id); showList(); } });
        li.append(x);
      }
      list.append(li);
    });
    AR.$("otherTitle").hidden = !list.children.length;
  }
  showList();

  AR.addBook = { read };
})();
