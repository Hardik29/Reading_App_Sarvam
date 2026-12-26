"""The reader's own books (TXT, EPUB) and a voice in another language than the text."""
import io
import json
import pathlib
import zipfile

from check import PAGE, watch

ROOT = pathlib.Path(__file__).resolve().parent.parent
STORY = (ROOT / "data" / "story.js").read_text(encoding="utf-8")
PARAGRAPHS = json.loads(STORY[STORY.index("{"):STORY.rindex(";")])["paragraphs"]


def txt():
    """Like a Project Gutenberg file: lines cut at 60 letters, with a header and a footer."""
    def wrap(text):
        lines, line = [], ""
        for word in text.split(" "):
            if len(line) + len(word) > 60:
                lines.append(line)
                line = ""
            line += (" " if line else "") + word
        return "\r\n".join(lines + [line])
    body = "\r\n\r\n".join(["CHAPTER ONE"] + [wrap(p) for p in PARAGRAPHS[:15]] + ["CHAPTER TWO"] + [wrap(p) for p in PARAGRAPHS[15:50]])
    return ("Title: A <b>Test</b> Book\r\nAuthor: Some One\r\n\r\n*** START OF THE BOOK ***\r\n\r\n" + body
            + "\r\n\r\n*** END OF THE BOOK ***\r\nLicence text").encode()


def epub():
    out = io.BytesIO()
    hindi = "यह एक छोटी सी परीक्षा वाली कहानी है और इसमें कई वाक्य हैं। " * 12
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("mimetype", "application/epub+zip", zipfile.ZIP_STORED)
        z.writestr("META-INF/container.xml", '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/a.opf"/></rootfiles></container>')
        z.writestr("OEBPS/a.opf", '''<package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>हिन्दी किताब</dc:title><dc:creator>लेखक</dc:creator></metadata>
          <manifest><item id="n" href="nav.xhtml" properties="nav"/><item id="b" href="text/two%20b.xhtml"/><item id="a" href="text/one.xhtml"/></manifest>
          <spine><itemref idref="n"/><itemref idref="a"/><itemref idref="b"/></spine></package>''')
        z.writestr("OEBPS/nav.xhtml", "<html><body><p>CONTENTS PAGE</p></body></html>")
        z.writestr("OEBPS/text/one.xhtml", f"<html><head><title>x</title></head><body><div><h1>अध्याय एक</h1><p>{hindi}</p></div><script>alert(1)</script></body></html>")
        z.writestr("OEBPS/text/two b.xhtml", f"<html><body><div>अध्याय <i>दो</i></div><p>{hindi}</p></body></html>")
    return out.getvalue()


def opened(page):
    page.wait_for_function("window.AR && AR.reader && AR.reader.index >= 0", timeout=60000)
    page.wait_for_selector("#loading", state="hidden", timeout=60000)


def add(page, name, data):
    page.click("#read [data-go=library]")
    with page.expect_navigation():
        page.set_input_files("#addFile", {"name": name, "mimeType": "application/octet-stream", "buffer": data})
    opened(page)


def run(browser):
    problems = []
    def expect(what, ok, seen=""):
        if not ok:
            problems.append(f"{what} {seen}")
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(15000)
    watch(page, problems)
    page.goto(PAGE)
    opened(page)

    # English page, Hindi voice: the page turns when the voice has read the same share of the paragraph
    page.click("#fontBtn")
    with page.expect_navigation():
        page.select_option("#voiceSelect", "hi")
    opened(page)
    expect("the text changed with the voice:", page.evaluate("AR.words[0][0]") == "THE")
    page.click("#listenBtn")
    page.wait_for_function("AR.listen.audio.currentTime > 0.2 && AR.listen.audio.src.endsWith('audio/hi/000.mp3')")
    page.evaluate("""(() => { const p = AR.reader.pages[AR.reader.index + 1].pieces[0];
      window.__i = AR.reader.index; AR.listen.audio.currentTime = AR.listen.timeOf(p.para, p.from) - 0.8; })()""")
    page.wait_for_function("AR.reader.index === __i + 1")
    page.click("#listenBtn")
    page.evaluate("AR.goTo(20, false)")
    place = page.evaluate("AR.settings.word")

    # a TXT book
    add(page, "test.txt", txt())
    book = page.evaluate("({ n: AR.words.length, first: AR.words[0].join(' '), second: AR.words[1].join(' '), last: AR.words.at(-1).join(' '), title: AR.bookTitle, turns: AR.story.timeline.map((t) => t.from) })")
    expect("TXT paragraphs:", book["n"] == 52 and book["first"] == "CHAPTER ONE" and book["second"] == PARAGRAPHS[0] and book["last"] == PARAGRAPHS[49], [book["n"], book["last"][:40]])
    expect("TXT title:", page.inner_text("#barTitle") == "A <b>Test</b> Book", page.inner_text("#barTitle"))
    expect("the picture does not change at chapter two:", 16 in book["turns"], book["turns"])
    expect("Listen, Language or Voice shows for an own book", not any(page.is_visible(x) for x in ("#listenBtn",)) and page.evaluate("langRow.hidden && voiceRow.hidden"))
    for _ in range(5):
        page.keyboard.press("ArrowRight")
        page.wait_for_timeout(80)
    own_place = page.evaluate("AR.settings.word")

    # an EPUB book in Hindi: read in the order of the spine, without the contents page and scripts
    add(page, "test.epub", epub())
    paras = page.evaluate("AR.words.map((w) => w.join(' '))")
    expect("EPUB text:", len(paras) == 4 and paras[0] == "अध्याय एक" and paras[2] == "अध्याय दो", [p[:20] for p in paras])
    expect("EPUB title and language:", page.evaluate("[AR.bookTitle, AR.language.code]") == ["हिन्दी किताब", "hi"])

    # files that are not books say so and change nothing
    page.click("#read [data-go=library]")
    for name, data, words in (("a.pdf", b"%PDF-1.4", "TXT or EPUB"), ("b.epub", b"PK\x03\x04broken", "damaged"), ("c.txt", b"too short", "No text"),
                              ("d.txt", ("これは日本語の本です。" * 40).encode(), "Japanese")):
        page.set_input_files("#addFile", {"name": name, "mimeType": "", "buffer": data})
        try:
            page.wait_for_function("(w) => addNote.textContent.includes(w)", arg=words, timeout=4000)
        except Exception:
            problems.append(f"{name}: the note says {page.inner_text('#addNote')!r}")
    # a full browser store
    page.evaluate("(() => { const s = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k.startsWith('ambient-book-')) throw new Error('full'); s.call(this, k, v); }; })()")
    page.set_input_files("#addFile", {"name": "test.txt", "mimeType": "", "buffer": txt()})
    page.wait_for_function("addNote.textContent.includes('no room')")
    expect("books in the list:", page.locator("#otherBooks li").count() == 2, page.locator("#otherBooks li").count())

    # every book keeps its own place
    with page.expect_navigation():
        page.click("#otherBooks li:nth-child(2) .other-open")
    opened(page)
    expect("the TXT book lost its place:", page.evaluate("AR.settings.word") == own_place, [own_place, page.evaluate("AR.settings.word")])
    page.click("#read [data-go=library]")
    with page.expect_navigation():
        page.click("#otherBooks li:nth-child(1) .other-open")
    opened(page)
    expect("the first book lost its place:", page.evaluate("AR.settings.word") == place, [place, page.evaluate("AR.settings.word")])

    # removing a book
    page.click("#read [data-go=library]")
    page.once("dialog", lambda d: d.accept())
    page.click("#otherBooks li:nth-child(1) .other-remove")
    left = page.evaluate("[AR.settings.books.length, Object.keys(localStorage).filter((k) => k.startsWith('ambient-book-')).length]")
    expect("removing a book:", left == [1, 1], left)
    page.close()
    return [f"[books] {p}" for p in problems]
