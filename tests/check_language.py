"""Language: the story shows in Hindi at the same place, bookmarks move along, and English comes back unchanged."""
import json
import pathlib

from check import PAGE, watch

ROOT = pathlib.Path(__file__).resolve().parent.parent
WHERE = """(() => { const r = AR.reader, x = r.pages[r.index].pieces[0], len = AR.words[x.para].length;
  return { para: x.para, share: x.from / len, scene: AR.root.dataset.scene, scenes: JSON.stringify(AR.scenes),
           text: document.getElementById('page').innerText }; })()"""


def pick(page, code):
    page.click("#fontBtn")
    with page.expect_navigation():
        page.select_option("#langSelect", code)
    page.wait_for_function("window.AR && AR.reader && AR.reader.index >= 0", timeout=60000)
    page.wait_for_selector("#loading", state="hidden", timeout=60000)


def run(browser):
    problems = []
    text = (ROOT / "data" / "story.hi.js").read_text(encoding="utf-8")
    hindi = json.loads(text[text.index("{"):text.rindex(";")])
    for name, size in (("phone", (390, 844)), ("laptop", (1280, 800))):
        page = browser.new_page(viewport={"width": size[0], "height": size[1]})
        page.set_default_timeout(15000)
        watch(page, problems)
        page.goto(PAGE)
        page.wait_for_function("AR.reader.index >= 0", timeout=60000)
        page.wait_for_selector("#loading", state="hidden", timeout=60000)
        if page.evaluate("AR.words.length") != len(hindi["paragraphs"]):
            problems.append("the Hindi story has another number of paragraphs")
        page.evaluate("AR.goTo(60, false)")
        page.click("#markBtn")
        before = page.evaluate(WHERE)

        pick(page, "hi")
        after = page.evaluate(WHERE)
        if not any("\u0900" <= c <= "\u097f" for c in after["text"]):
            problems.append(f"{name}: the page is not in Hindi: {after['text'][:60]}")
        if abs(after["para"] + after["share"] - before["para"] - before["share"]) > 0.5 or after["scenes"] != before["scenes"]:
            problems.append(f"{name}: another place after changing language: {before['para']} {before['share']:.2f} -> {after['para']} {after['share']:.2f}")
        if page.evaluate("AR.settings.marks.length") != 1:
            problems.append(f"{name}: the bookmark is gone")
        # Listen reads the Hindi sound from this page
        page.click("#listenBtn")
        try:
            page.wait_for_function("""(() => { const p = AR.reader.pages[AR.reader.index].pieces[0], a = AR.listen.audio;
              return !a.paused && a.src.endsWith('audio/hi/' + String(p.para).padStart(3, '0') + '.mp3')
                && a.currentTime > AR.listen.timeOf(p.para, p.from) + 0.2; })()""", timeout=8000)
        except Exception:
            problems.append(f"{name}: the Hindi voice does not play: {page.evaluate('AR.listen.audio.src')}")
        page.click("#listenBtn")

        # every Hindi page fits, and every word is on a page
        bad = page.evaluate("""(() => { const out = []; let words = 0; const el = document.getElementById('page');
          AR.reader.pages.forEach((p, i) => { AR.render(i); if (el.scrollHeight - el.clientHeight > 2) out.push(i);
            (p.pieces || []).forEach((x) => { words += x.to - x.from; }); });
          AR.render(AR.reader.index);
          return { out, missing: AR.totalWords - words, breaks: AR.reader.pages.filter((p) => p.type === 'text'
            && !/[.!?;:\u0964][\u2019\u201d)]*$/.test(AR.words[p.pieces.at(-1).para][p.pieces.at(-1).to - 1])).length }; })()""")
        if bad["out"] or bad["missing"]:
            problems.append(f"{name}: Hindi pages too long {bad['out']}, words missing {bad['missing']}")

        # arrow keys inside the language list do not turn the page
        index = page.evaluate("AR.reader.index")
        page.evaluate("document.getElementById('langSelect').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))")
        if page.evaluate("AR.reader.index") != index:
            problems.append(f"{name}: a key in the language list turned the page")

        pick(page, "en")
        back = page.evaluate(WHERE)
        if abs(back["para"] + back["share"] - before["para"] - before["share"]) > 0.5 or not page.is_visible("#listenBtn"):
            problems.append(f"{name}: English did not come back at the same place: {back['para']}")
        page.close()
    return [f"[language] {p}" for p in problems]
