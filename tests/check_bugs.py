"""Bugs B-003 (same title), B-004 (full hook teaser), B-005 (Aa menu off the text), B-008 (landscape phone)."""
import re

from check import PAGE, watch

TITLE = "The Wisdom of Father Brown"


def open_reader(browser, w, h, problems):
    page = browser.new_page(viewport={"width": w, "height": h})
    watch(page, problems)
    page.add_init_script("localStorage.setItem('ambient-reading', JSON.stringify({started: true, word: -1}))")
    page.goto(PAGE)
    library_title = page.inner_text("#cardTitle")
    page.click("#readBtn")
    page.wait_for_function("AR.reader.index >= 0", timeout=90000)
    page.wait_for_selector("#loading", state="hidden", timeout=90000)
    return page, library_title


def run(browser):
    problems = []
    page, lib = open_reader(browser, 390, 844, problems)
    bar = page.inner_text("#barTitle")
    prep = page.text_content("#prepTitle")
    if lib != TITLE or bar != TITLE or prep != TITLE:
        problems.append(f"B-003: library {lib!r} / reader {bar!r} / prepare {prep!r}, want {TITLE!r}")

    for ep in range(page.evaluate("AR.scenes.length") - 1):
        t = page.evaluate(f"AR.teaserFor({ep})")
        ok_end = re.search(r"[.!?][’”)]*$", t) or (t.endswith(" …") and len(re.sub(r"\W", "", t.split()[-2])) >= 3)
        if len(t.split()) > 31 or not ok_end:
            problems.append(f"B-004: teaser {ep}: {t!r}")
    hooks = page.evaluate("AR.reader.pages.map((pg, i) => pg.type === 'hook' ? i : -1).filter((i) => i >= 0)")
    for i in hooks:
        page.evaluate(f"AR.goTo({i}, false)")
        page.wait_for_selector('[data-act="next-scene"]', timeout=5000)
        ep = page.evaluate(f"AR.reader.pages[{i}].ep")
        if page.inner_text(".teaser") != page.evaluate(f"AR.teaserFor({ep})"):
            problems.append(f"B-004: hook page {i} teaser differs from AR.teaserFor({ep})")
        tb = page.evaluate("document.querySelector('.teaser').getBoundingClientRect().bottom")
        bt = page.evaluate("document.querySelector('[data-act=next-scene]').getBoundingClientRect().top")
        if tb > bt:
            problems.append(f"B-004: hook page {i} teaser bottom {tb} overlaps button top {bt}")

    n_portrait = page.evaluate("AR.reader.pages.length")
    page.evaluate(f"AR.goTo({hooks[0]} - 1, false)")
    page.wait_for_timeout(400)
    page.click("#fontBtn")
    menu_top = page.evaluate("document.getElementById('fontMenu').getBoundingClientRect().top")
    text_bottom = page.evaluate("(() => { const p = document.querySelectorAll('#page p'); return p.length ? p[p.length - 1].getBoundingClientRect().bottom : 0; })()")
    if menu_top < text_bottom:
        problems.append(f"B-005: phone menu top {menu_top} overlaps text bottom {text_bottom}")
    page.close()

    page, _ = open_reader(browser, 1280, 800, problems)
    page.click("#fontBtn")
    top = page.evaluate("document.getElementById('fontMenu').getBoundingClientRect().top")
    if top >= 120:
        problems.append(f"B-005: laptop menu top {top}, want < 120")
    page.close()
    problems += landscape(browser, n_portrait)
    return [f"[bugs] {p}" for p in problems]


LINES_JS = """(() => { const out = [];
  document.querySelectorAll('#page p').forEach((p) => { const r = document.createRange(); r.selectNodeContents(p);
    for (const q of r.getClientRects()) out.push([q.top, q.bottom]); });
  return out; })()"""


def landscape(browser, portrait_pages):
    """B-008: a phone on its side (844x390) shows full lines of text, no picture, and the book still works after turning."""
    problems = []
    page, _ = open_reader(browser, 844, 390, problems)
    first = page.evaluate("AR.reader.pages.map((pg, i) => pg.type === 'text' ? i : -1).filter((i) => i >= 0).slice(0, 10)")
    print(f"[bugs] landscape 844x390: {page.evaluate('AR.reader.pages.length')} pages")
    for i in first:
        page.evaluate(f"AR.goTo({i}, false)")
        page.wait_for_timeout(120)
        lines = len({round(t) for t, b in page.evaluate(LINES_JS)})
        over = page.evaluate("(() => { const e = document.getElementById('page'); return e.scrollHeight - e.clientHeight; })()")
        if lines < 4 or over > 2:
            problems.append(f"B-008: landscape page {i} has {lines} lines, overflow {over} px (want >= 4 lines, <= 2 px)")
    # the F7 strip, on every one of these pages: whole inside the page box and not on the text (or not shown at all)
    shown_on = 0
    for i in first:
        page.evaluate(f"AR.goTo({i}, false)")
        page.wait_for_timeout(150)
        page.evaluate("AR.settings.word = 2000; AR.lastTime.show()")
        page.wait_for_timeout(300)
        if page.evaluate("AR.lastTime.isShown()"):
            shown_on += 1
            strip = page.evaluate("(() => { const r = document.getElementById('lastTime').getBoundingClientRect(), b = document.getElementById('pageBox').getBoundingClientRect(); return [r.top, r.bottom, b.top, b.bottom]; })()")
            text = page.evaluate(LINES_JS)
            if strip[0] < strip[2] - 1 or strip[1] > strip[3] + 1:
                problems.append(f"B-008: landscape page {i}: Last time strip {strip[:2]} is cut by the page box {strip[2:]}")
            if any(t < strip[1] and b > strip[0] for t, b in text):
                problems.append(f"B-008: landscape page {i}: Last time strip is on top of the text")
        page.evaluate("AR.lastTime.hide()")
    print(f"[bugs] landscape Last time strip shown on {shown_on} of {len(first)} pages")
    if not shown_on:
        problems.append("B-008: landscape Last time strip never showed")
    # no picture, no strokes
    pic = page.evaluate("[...document.querySelectorAll('#scenes, #brown, #stage canvas')].filter((e) => getComputedStyle(e).visibility !== 'hidden').length")
    if pic or page.evaluate("Stage.state().emotion !== null"):
        problems.append("B-008: landscape still shows the picture or a feeling")
    # turn to portrait and back: same pages as at the start, same place in the book
    n_land_before = page.evaluate("AR.reader.pages.length")
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(700)
    n_portrait = page.evaluate("AR.reader.pages.length")
    if not page.evaluate("getComputedStyle(document.getElementById('scenes')).visibility === 'visible'"):
        problems.append("B-008: after turning to portrait the picture is not back")
    page.set_viewport_size({"width": 844, "height": 390})
    page.wait_for_timeout(700)
    n_land = page.evaluate("AR.reader.pages.length")
    print(f"[bugs] portrait {n_portrait} pages (before {portrait_pages}), landscape {n_land} pages (before {n_land_before})")
    if n_portrait != portrait_pages:
        problems.append(f"B-008: portrait has {n_portrait} pages after turning, {portrait_pages} before")
    if n_land != n_land_before:
        problems.append(f"B-008: landscape has {n_land} pages after turning, {n_land_before} before")
    # turning again and again does not move the reader back: the saved word stays, a hook page stays a hook page
    hook = page.evaluate("AR.reader.pages.find((pg) => pg.type === 'hook')")
    for word, kind in ((2000, "text"), (hook["word"], "hook")):
        page.evaluate(f"AR.settings.word = {word}")
        for w, h in ((390, 844), (844, 390), (390, 844), (844, 390), (390, 844)):
            page.set_viewport_size({"width": w, "height": h})
            page.wait_for_timeout(700)
            saved = page.evaluate("AR.settings.word")
            now = page.evaluate("AR.reader.pages[AR.reader.index].type")
            if saved != word:
                problems.append(f"B-008: turning {w}x{h} moved the saved word {word} to {saved}")
            if kind == "hook" and now != "hook":
                problems.append(f"B-008: turning {w}x{h} moved the hook page to a {now} page")
        page.set_viewport_size({"width": 844, "height": 390})
        page.wait_for_timeout(700)
    page.close()
    return problems
