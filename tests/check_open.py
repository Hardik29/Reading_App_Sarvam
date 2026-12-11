"""Opening the book is fast: the first page shows within 3 s with no long freeze, the rest loads in the background."""
import io
import time

from PIL import Image

from check import PAGE, watch

OPEN_LIMIT_MS = 3000
TASK_LIMIT_MS = 300    # the longest the page may freeze while the book opens, also with no GPU
CLOSE_LIMIT_MS = 500   # the waiting screen is gone this soon after the first scene has loaded
LONG_TASKS = """window.__long = [];
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); })
    .observe({ type: 'longtask', buffered: true });"""


def run(browser):
    problems = []
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    page.add_init_script(LONG_TASKS)
    watch(page, problems)
    t0 = time.time()
    page.goto(PAGE)
    page.wait_for_function("AR.reader.index >= 0", timeout=90000, polling=100)
    ms = round((time.time() - t0) * 1000)
    print(f"[open] first page after {ms} ms")
    if ms > OPEN_LIMIT_MS:
        problems.append(f"book opened after {ms} ms, limit {OPEN_LIMIT_MS}")

    page.wait_for_function("Stage.state().emotion", timeout=10000)
    page.wait_for_timeout(1000)   # the first strokes (and p5.brush's start-up) belong to the opening
    longest = max(page.evaluate("window.__long"), default=0)
    print(f"[open] longest task {longest} ms")
    if longest >= TASK_LIMIT_MS:
        problems.append(f"opening froze the page for {longest} ms, limit {TASK_LIMIT_MS}")

    line = page.evaluate("document.getElementById('loadLine').textContent").replace(" …", "").strip()
    want = page.evaluate("""(() => {
      const pg = AR.reader.pages[AR.reader.index];
      const w = pg.type === 'text' ? AR.words[pg.pieces[0].para].slice(pg.pieces[0].from, pg.pieces[0].to) : AR.words[0];
      return w.join(' ');
    })()""")
    if not line or not want.startswith(line):
        problems.append(f"loadLine {line!r} is not the start of the first page {want[:60]!r}")

    # jump at once to the last text page while the rest still loads
    page.evaluate("""(() => { const s = document.getElementById('slider');
      s.value = AR.reader.pages.length - 1; s.dispatchEvent(new Event('input')); })()""")
    page.wait_for_function("Stage.isLoaded(AR.sceneNames)", timeout=90000, polling=500)
    page.wait_for_timeout(2500)
    shown, wanted = page.evaluate("[Stage.current(), AR.reader.pages[AR.reader.index].scene.scene]")
    if shown != wanted:
        problems.append(f"stage shows {shown!r}, page wants {wanted!r}")

    ctx.close()
    return [f"[open] {p}" for p in problems] + run_waiting(browser) + run_late_images(browser) + run_keys_while_opening(browser)


def hero_drawn(page, width, height):
    """True when the stage strip under the waiting screen has dark pixels where Father Brown stands."""
    for _ in range(20):
        if page.evaluate("!document.getElementById('loading').hidden"):
            shot = Image.open(io.BytesIO(page.screenshot())).convert("L")
            area = shot.crop((width // 2 - 70, height - 140, width // 2 + 70, height - 50))
            if sum(1 for v in area.getdata() if v < 100) > 50:
                return True
        page.wait_for_timeout(150)
    return False


def run_waiting(browser):
    """While the book opens, Father Brown is on screen (also with reduced motion: one still frame)."""
    problems = []
    for name, reduced in (("walking", "no-preference"), ("reduced motion", "reduce")):
        held = []   # the first scene's image never arrives while we look, so the waiting screen stays
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion=reduced)
        page = ctx.new_page()
        watch(page, problems)
        page.route("**/img/seafront.webp", lambda route: held.append(route))
        page.goto(PAGE)
        if not hero_drawn(page, 390, 844):
            problems.append(f"waiting screen ({name}): no Father Brown drawn on the stage strip")
        for route in held:
            route.abort()
        ctx.close()
    return [f"[open] {p}" for p in problems]


def run_late_images(browser):
    """The first scene's images come 2 s late: its colours and a walking Father Brown fill the wait, then it closes at once."""
    problems = []
    held = []
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    watch(page, problems)
    page.route("**/img/seafront*.webp", lambda route: held.append(route))
    page.goto(PAGE)
    page.wait_for_selector("#loading", state="visible", timeout=10000)
    poses = set()
    for _ in range(40):
        poses.add(page.evaluate("document.querySelector('#brown img.on').dataset.pose"))
        page.wait_for_timeout(50)
    if not page.is_visible("#loading"):
        problems.append("late images: the waiting screen closed before the first scene had loaded")
    if not {"walk-1", "walk-2", "walk-3"} <= poses:
        problems.append(f"late images: Father Brown does not walk, poses seen {sorted(poses)}")
    if not page.is_visible("#scenes [data-scene=seafront]"):
        problems.append("late images: the waiting screen does not show the first scene")
    if page.locator("#loading .meter, #loadPct").count():
        problems.append("the waiting screen still has a percentage or a meter")
    if page.evaluate("Stage.state().emotion !== null || Stage.state().looping"):
        problems.append("late images: the p5.brush canvas draws behind the waiting screen")
    for route in held:
        route.continue_()
    ms = page.evaluate("""(async () => {
      await AR.layers.load('seafront');
      const t0 = performance.now();
      while (!document.getElementById('loading').hidden && performance.now() - t0 < 3000) await new Promise(requestAnimationFrame);
      return Math.round(performance.now() - t0);
    })()""")
    print(f"[open] waiting screen gone {ms} ms after the first scene")
    if ms > CLOSE_LIMIT_MS:
        problems.append(f"the waiting screen closed {ms} ms after the first scene had loaded, limit {CLOSE_LIMIT_MS}")
    page.wait_for_timeout(300)
    if page.evaluate("Stage.current()") != "seafront" or not page.is_visible("#page"):
        problems.append("late images: the book did not open on the sea-front")
    ctx.close()
    return [f"[open] {p}" for p in problems]


def run_keys_while_opening(browser):
    """Keys pressed while the book is still opening do nothing: no error, no saved place, no streak."""
    problems = []
    held = []
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    watch(page, problems)
    page.route("**/img/seafront*.webp", lambda route: held.append(route))
    page.goto(PAGE)
    page.wait_for_selector("#loading", state="visible", timeout=10000)
    saved = "JSON.stringify([AR.settings.word, AR.settings.streak])"
    before = page.evaluate(saved)
    if page.evaluate("AR.reader.index") != -1:
        problems.append("keys while opening: the book is already open, the test cannot look at the wait")
    for key in ("ArrowRight", "Space", "ArrowUp", "ArrowDown", "ArrowRight", "ArrowLeft"):
        page.keyboard.press(key)
    page.wait_for_timeout(300)
    if page.evaluate(saved) != before:
        problems.append(f"keys while opening changed the saved word or streak: {before} -> {page.evaluate(saved)}")
    if page.evaluate("AR.reader.index") != -1:
        problems.append("keys while opening moved the reader")
    for route in held:
        route.continue_()
    ctx.close()
    return [f"[open] {p}" for p in problems]
