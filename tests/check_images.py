"""Cycle 4: the scenes are Flow images (js/stage/layers.js).

  1. every backdrop is under 300 KB and img/ is under 3 MB,
  2. a backdrop that does not load never stops the book from opening: the scene then shows its sky colours only,
  3. fast page turns and a slider jump end on the standing pose and the right scene,
  4. the backdrop covers the stage after turning the phone, on the first and last sea-front page,
  5. on a tall phone the sea-front's hills start below the half-page text, with only sky above."""
import io
import pathlib

from PIL import Image

from check import PAGE, watch

SIZES = [("phone", 390, 844), ("laptop", 1280, 800)]
IMG = pathlib.Path(__file__).resolve().parent.parent / "img"
BACKDROPS = ["seafront", "memory", "wind", "twilight", "room", "dark", "idea", "release"]
BACKDROP_KB, TOTAL_KB = 300, 3000
PAGE_FILL = 0.55   # same as js/reader/pagination.js: text fills at most this much of #page
DIFF = 40          # sum of RGB differences from the sky that counts as landscape (the paper grain of the sky stays under it)
LIMIT = """(() => {
  const el = document.getElementById('page'), cs = getComputedStyle(el), r = el.getBoundingClientRect();
  const pt = parseFloat(cs.paddingTop), pb = parseFloat(cs.paddingBottom);
  return r.top + pt + pb + (r.height - pt - pb) * %s;
})()""" % PAGE_FILL
BOXES = """(() => {
  const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
  const back = document.querySelector('#scenes [data-scene=seafront] .back');
  return [box(document.getElementById('stage')), back ? box(back) : null];
})()"""


def open_reader(browser, problems, w, h, abort=None):
    ctx = browser.new_context(viewport={"width": w, "height": h})
    ctx.add_init_script("localStorage.setItem('ambient-reading', JSON.stringify({started: true, word: 0, dark: false}))")
    page = ctx.new_page()
    watch(page, problems)
    stopped = []
    if abort:
        page.route(abort, lambda route: (stopped.append(route.request.url), route.abort()))
    page.goto(PAGE)
    page.click("#readBtn")
    page.wait_for_function("AR.reader.index >= 0", timeout=10000)
    page.wait_for_selector("#loading", state="hidden", timeout=10000)
    return ctx, page, stopped


def file_sizes():
    problems = []
    files = list(IMG.glob("*.webp"))
    for f in files:
        if f.stem in BACKDROPS and f.stat().st_size >= BACKDROP_KB * 1024:
            problems.append(f"{f.name} is {f.stat().st_size // 1024} KB, limit {BACKDROP_KB}")
    total = sum(f.stat().st_size for f in files) // 1024
    if total >= TOTAL_KB:
        problems.append(f"img/ is {total} KB, limit {TOTAL_KB}")
    return problems


def missing_image(browser, w, h):
    problems = []
    ctx, page, stopped = open_reader(browser, problems, w, h, abort="**/img/seafront.webp")
    if not stopped:
        problems.append("missing image: the sea-front image was never asked for")
    loaded, scene, imgs, sky = page.evaluate("""(async () => [await AR.layers.load('seafront'), Stage.current(),
      document.querySelectorAll('#scenes [data-scene=seafront] .back').length,
      getComputedStyle(document.querySelector('#scenes [data-scene=seafront]')).backgroundImage])()""")
    if loaded is not False or scene != "seafront" or imgs or "gradient" not in sky:
        problems.append(f"missing image: load {loaded}, scene {scene}, {imgs} images, background {sky}; want sky colours only")
    ctx.close()
    return problems


def fast_turns(page):
    problems = []
    for _ in range(12):
        page.keyboard.press("ArrowRight")
        page.wait_for_timeout(100)
    page.evaluate("""(() => { const s = document.getElementById('slider');
      s.value = AR.reader.pages.length; s.dispatchEvent(new Event('input')); })()""")
    page.wait_for_timeout(2000)
    walking, pose, shown, want, i, n = page.evaluate("""[Stage.state().walking,
      [...document.querySelectorAll('#brown img.on')].map((m) => m.dataset.pose).join(), Stage.current(),
      AR.reader.pages[AR.reader.index].scene.scene, AR.reader.index, AR.reader.pages.length]""")
    if walking or pose != "stand" or shown != want or i != n - 1:
        problems.append(f"fast turns: walking {walking}, pose {pose}, stage {shown!r}, page {i + 1} of {n} wants {want!r}")
    layers = page.evaluate("[...document.querySelectorAll('#scenes > *')].map((e) => [e.dataset.scene, getComputedStyle(e).opacity])")
    if layers != [[want, "1"]]:
        problems.append(f"fast turns: layers on the stage {layers}, want only {want!r} at full opacity")
    return problems


def rotate(page):
    problems = []
    for which in ("first", "last"):
        for w, h in ((390, 844), (844, 390), (390, 844)):
            page.set_viewport_size({"width": w, "height": h})
            page.wait_for_timeout(1000)   # the reader re-fits 200 ms after a resize
            page.evaluate("""(which) => { const at = AR.reader.pages.map((q, i) => q.scene.scene === 'seafront' ? i : -1).filter((i) => i >= 0);
              const end = at.find((i) => !at.includes(i + 1));   // the last page of the first run
              AR.goTo(which === 'first' ? at[0] : end, false); }""", which)
            page.wait_for_timeout(1000)
            stage, back = page.evaluate(BOXES)
            if not back:
                problems.append(f"{which} sea-front page at {w}x{h}: no backdrop")
            elif back[0] > stage[0] + 0.5 or back[2] < stage[2] - 0.5 or abs(back[3] - stage[3]) > 0.5 or back[1] > stage[1] + 0.5:
                problems.append(f"{which} sea-front page at {w}x{h}: backdrop {back} does not cover the stage {stage}")
    return problems


def hills(page):
    """First sea-front text page, text hidden: only sky down to the text line, landscape 70 px below it."""
    problems = []
    page.evaluate("AR.goTo(AR.reader.pages.findIndex((q) => q.type === 'text' && q.scene.scene === 'seafront'), false)")
    page.evaluate("Stage.setAmbient(false)")   # no birds in the shot
    page.wait_for_timeout(1500)
    limit = int(page.evaluate(LIMIT))
    page.add_style_tag(content="#pageBox, .read-head { visibility: hidden !important; }")
    img = Image.open(io.BytesIO(page.screenshot())).convert("RGB")
    page.evaluate("document.querySelector('style:last-of-type').remove()")

    def landscape(y):
        row = [img.getpixel((x, y)) for x in range(img.width)]
        return sum(1 for px in row if sum(abs(a - b) for a, b in zip(px, ref)) > DIFF) / len(row)

    sky = sorted((img.getpixel((x, limit - 40)) for x in range(img.width)), key=sum)
    ref = sky[len(sky) // 2]
    above, below = max(landscape(y) for y in range(limit - 60, limit)), landscape(limit + 70)
    print(f"[images] text line {limit} px: {above:.0%} landscape in the 60 px above it, {below:.0%} at 70 px below")
    if above > 0.05:
        problems.append(f"landscape above the text line ({above:.0%} of a row, want sky only)")
    if below < 0.5:
        problems.append(f"70 px below the text line is still sky ({below:.0%} landscape, want 50 %+)")
    return problems


def run(browser):
    problems = file_sizes()
    for name, w, h in SIZES:
        found = missing_image(browser, w, h)
        ctx, page, _ = open_reader(browser, found, w, h)
        if not page.evaluate("!!AR.layers"):
            ctx.close()
            return ["[images] AR.layers is missing"]
        if page.evaluate("AR.layers.load('seafront')") is not True:
            found.append("load('seafront') did not give true")
        found += fast_turns(page)
        if name == "phone":
            found += hills(page)
            found += rotate(page)
        ctx.close()
        problems += [f"{name}: {p}" for p in found]
    return [f"[images] {p}" for p in problems]
