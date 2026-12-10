"""Cycle 4: one p5.brush feeling per scene (js/stage/emotion.js), and the surprises beside Father Brown.

  1. every stroke of every feeling and surprise stays below the text, a feeling uses 16 strokes at most,
     and a surprise stays within 110 world units of Father Brown,
  2. two seconds into each scene its feeling runs; it does not carry over into the next scene,
  3. the text looks exactly the same with the feeling as without it (a shot every 500 ms),
  4. the canvas rests between two runs of a feeling, and after one that plays only once,
  5. no feeling with reduced motion or with Living Pages off,
  6. B-011: turning bedtime on while reading spaces the surprises ahead 10 to 12 text pages apart."""
import io

from PIL import Image, ImageChops

from check import PAGE, watch
from check_sync import set_bedtime

SCENES = ["seafront", "memory", "wind", "twilight", "room", "dark", "idea", "release"]
SIZES = [("phone", 390, 844), ("laptop", 1280, 800)]
LOOPING = "Stage.state().looping"

# Draw everything with brush calls that only note their points (world units), at many moments and text heights.
STROKES = """(() => {
  const bad = new Set();
  let pts = [], strokes = 0;
  const p = { randomSeed() {} };
  const real = {};
  const fake = { line(a, b, c, d) { strokes++; pts.push([a, b], [c, d]); }, spline(list) { strokes++; pts.push(...list); },
    beginShape() { strokes++; }, vertex(x, y) { pts.push([x, y]); }, endShape() {}, circle() { bad.add('brush.circle is not checked'); } };
  for (const k in fake) { real[k] = brush[k]; brush[k] = fake[k]; }
  const at = (name, scene, view, t, draw, isSurprise) => {
    pts = []; strokes = 0;
    draw();
    if (pts.some(([x, y]) => !isFinite(x) || !isFinite(y))) bad.add(name + ': a point is not a number');
    if (pts.some(([x, y]) => y < view.textBottom + 4 - 0.01)) bad.add(name + ': above the text bottom ' + view.textBottom);
    if (!isSurprise && strokes > 16) bad.add(name + ': ' + strokes + ' strokes in one frame');
    if (isSurprise && pts.some(([x]) => Math.abs(x - 300) > 110)) bad.add(name + ': more than 110 from Father Brown');
    if (name === 'dark' && pts.some(([x, y]) => y < 280 - 0.01 || Math.abs(x - 300) < 40)) bad.add('dark: above the middle or over Father Brown');
    return strokes;
  };
  const drawn = {};
  for (const textBottom of [180, 250, 330, 400]) for (let n = 0; n <= 100; n++) {
    const t = n / 100, view = { scale: 1.5, top: 0, left: 170, textBottom };
    for (const s of Object.keys(AR.emotion.PLAN)) {
      const c = at(s, s, view, t, () => AR.emotion.draw(p, AR.paletteFor(s), s, t, view), false);
      drawn[s] = Math.max(drawn[s] || 0, c);
    }
    for (const k of Object.keys(AR.surpriseArt.LIFE)) {
      const c = at(k, 'seafront', view, t, () => AR.surpriseArt.draw(p, AR.paletteFor('release'), k, t, view), true);
      drawn[k] = Math.max(drawn[k] || 0, c);
    }
  }
  Object.assign(brush, real);
  return { bad: [...bad].slice(0, 8), drawn };
})()"""

TEXT_BOXES = """(() => [...document.querySelectorAll('#page p')].map((e) => {
  const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }))()"""


PIXELS = """(() => { const c = document.querySelector('#stage canvas'), d = document.createElement('canvas');
  d.width = c.width; d.height = c.height;
  const g = d.getContext('2d'); g.drawImage(c, 0, 0);
  const px = g.getImageData(0, 0, d.width, d.height).data;
  let n = 0, white = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 60) { n++; if (Math.min(px[i], px[i + 1], px[i + 2]) > 200) white++; }
  return [n, white]; })()"""


def open_reader(browser, problems, w, h, motion="no-preference"):
    ctx = browser.new_context(viewport={"width": w, "height": h}, reduced_motion=motion)
    ctx.add_init_script("localStorage.setItem('ambient-reading', JSON.stringify({started: true, word: 0, dark: false}))")
    page = ctx.new_page()
    watch(page, problems)
    page.goto(PAGE)
    page.click("#readBtn")
    page.wait_for_function("AR.reader.index >= 0", timeout=90000)
    page.wait_for_selector("#loading", state="hidden", timeout=90000)
    page.wait_for_function("Stage.isLoaded(AR.sceneNames)", timeout=90000)
    set_bedtime(page, False)
    return ctx, page


def enter(page, scene, last=False):
    """Go to the first (or last) text page of a scene, coming from another scene, and wait until it is on the stage."""
    page.evaluate("""([s, last]) => { const at = (f) => AR.reader.pages.findIndex((q) => q.type === 'text' && f(q.scene.scene));
      if (Stage.current() === s) AR.goTo(at((x) => x !== s), false);
      AR.goTo(last ? AR.reader.pages.findLastIndex((q) => q.type === 'text' && q.scene.scene === s) : at((x) => x === s), false); }""", [scene, last])
    page.wait_for_function("(s) => Stage.current() === s", arg=scene, timeout=10000)


def shot(page):
    return Image.open(io.BytesIO(page.screenshot())).convert("RGB")


def strokes_check(page):
    r = page.evaluate(STROKES)
    problems = list(r["bad"])
    for s in SCENES + ["flock", "fox", "lamp", "star", "moth", "wisp"]:
        if s not in r["drawn"]:
            problems.append(f"{s}: not in AR.emotion.PLAN or AR.surpriseArt.LIFE")
    for s in set(SCENES) - {"room", "idea"}:   # these two need the image of the scene on the stage
        if not r["drawn"].get(s):
            problems.append(f"{s}: draws nothing")
    return problems


def scene_check(page, scene):
    problems = []
    before = page.evaluate("Stage.current()")
    enter(page, scene)
    page.wait_for_timeout(2000)
    now = page.evaluate("Stage.state().emotion")
    if now != scene:
        problems.append(f"{scene}: emotion {now!r} two seconds in (was {before!r})")
        return problems
    shots = []
    for _ in range(6):   # the scene colours settle 1.6 s after entry
        shots.append(shot(page))
        page.wait_for_timeout(500)
    boxes = page.evaluate(TEXT_BOXES)
    page.evaluate("Stage.setAmbient(false)")
    page.wait_for_timeout(400)
    if page.evaluate("Stage.state().emotion") is not None:
        problems.append(f"{scene}: a feeling runs with Living Pages off")
    plain = shot(page)
    page.evaluate("Stage.setAmbient(true)")
    for k, img in enumerate(shots):
        for box in boxes:
            worst = max(hi for _, hi in ImageChops.difference(img.crop(box), plain.crop(box)).getextrema())
            if worst > 2:
                problems.append(f"{scene}: shot {k}: the feeling changes the text in {box} (by {worst})")
                break
    return problems


def drawn_check(page, scene, last=False):
    """The feeling really shows: some pixels of the canvas are painted, in every frame and without white specks."""
    enter(page, scene, last)
    counts, white = [], 0
    for _ in range(6):
        page.wait_for_timeout(350)
        n, w = page.evaluate(PIXELS)
        counts.append(n)
        white = max(white, w)
    problems = []
    if max(counts) < 60:
        problems.append(f"{scene}{' (last page)' if last else ''}: the feeling covers only {max(counts)} pixels")
    if 0 in counts[counts.index(max(counts)):] and scene != "release":
        problems.append(f"{scene}: the feeling flickers, painted pixels {counts}")
    if scene in ("seafront", "twilight", "dark") and white:
        problems.append(f"{scene}: {white} white pixels round dark strokes")
    return problems


def last_time_check(page):
    """The "Last time" strip shows without a page turn: the birds keep clear of it, and may come back when it hides."""
    problems = []
    enter(page, "twilight")
    page.wait_for_timeout(4000)
    painted = """(() => { const r = document.getElementById('lastTime').getBoundingClientRect();
      const c = document.querySelector('#stage canvas'), top = c.getBoundingClientRect().top;
      const d = document.createElement('canvas'); d.width = c.width; d.height = c.height;
      const g = d.getContext('2d'); g.drawImage(c, 0, 0);
      const px = g.getImageData(0, Math.round(r.top - top), c.width, Math.round(r.height)).data;
      let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 20) n++;
      return [n, Math.round(r.height)]; })()"""
    page.evaluate("AR.lastTime.show()")
    for _ in range(4):
        page.wait_for_timeout(400)
        n, high = page.evaluate(painted)
        if not high:
            problems.append("last time: the strip does not show")
        if n:
            problems.append(f"last time: {n} painted pixels behind the strip")
            break
    page.evaluate("AR.lastTime.hide()")
    return problems


def rest_check(page):
    problems = []
    for scene in ("dark", "release"):   # play once, then the canvas stops
        enter(page, scene)
        page.wait_for_timeout(page.evaluate(f"AR.emotion.PLAN.{scene}.on") + 1000)
        if page.evaluate(LOOPING):
            problems.append(f"{scene}: the canvas still draws 1 s after the feeling ended")
        if page.evaluate("Stage.state().emotion") is not None:
            problems.append(f"{scene}: the feeling did not end")
    enter(page, "idea")   # on 4 s, rest 8 s
    page.wait_for_timeout(5500)
    if page.evaluate(LOOPING) or page.evaluate("Stage.state().emotion") is not None:
        problems.append("idea: the canvas does not rest after the feeling")
    page.wait_for_timeout(8000)
    if not page.evaluate(LOOPING) or page.evaluate("Stage.state().emotion") != "idea":
        problems.append("idea: the feeling does not come back after its rest")
    return problems


def bedtime_check(page):
    """Read on until the first surprise, turn bedtime on three pages later, read on: the next gaps are 10 to 12 text pages."""
    page.evaluate("AR.goTo(0, false); AR.surprises.replan()")
    turns, switched = 0, None
    while turns < page.evaluate("AR.reader.pages.length") - 1 and page.evaluate("AR.surprises.shown.length") < 5:
        page.keyboard.press("ArrowRight")
        page.wait_for_timeout(200)
        page.evaluate("Stage.setAmbient(false); Stage.setAmbient(true)")   # end a surprise at once, so the next one is never refused
        turns += 1
        n = page.evaluate("AR.surprises.shown.length")
        if n and switched is None:
            switched = turns + 3
        if turns == switched:
            set_bedtime(page, True)
    shown, texts = page.evaluate("[AR.surprises.shown.map((s) => s.page), AR.reader.pages.map((q) => q.type === 'text')]")
    set_bedtime(page, False)
    ords = [sum(texts[: i + 1]) for i in shown]
    gaps = [b - a for a, b in zip(ords, ords[1:])]
    print(f"[emotion] surprises on text pages {ords} with bedtime from page {switched}")
    if len(gaps) < 2 or any(not 10 <= g <= 12 for g in gaps):
        return [f"bedtime while reading: gaps {gaps} text pages, want 10 to 12"]
    if len(set(shown)) != len(shown):
        return [f"a surprise came twice on one page: {shown}"]
    return []


def run(browser):
    problems = []
    for name, w, h in SIZES:
        found = []
        ctx, page = open_reader(browser, found, w, h)
        if not page.evaluate("!!AR.emotion"):
            ctx.close()
            return ["[emotion] AR.emotion is missing"]
        if page.evaluate("typeof window.draw") != "undefined":
            found.append("window.draw exists: p5 starts a second, endless drawing loop")
        for scene in SCENES:
            found += scene_check(page, scene)
            found += drawn_check(page, scene)
        for scene in ("idea", "room"):   # the lamp and the window pan along with the image
            found += drawn_check(page, scene, last=True)
        if name == "phone":
            found += strokes_check(page)
            found += last_time_check(page)
            found += rest_check(page)
            found += bedtime_check(page)
        ctx.close()
        problems += [f"{name}: {p}" for p in found]

    ctx, page = open_reader(browser, problems, 390, 844, motion="reduce")
    page.wait_for_timeout(2000)
    if page.evaluate("Stage.state().emotion") is not None or page.evaluate(LOOPING):
        problems.append("a feeling runs with reduced motion")
    ctx.close()
    return [f"[emotion] {p}" for p in problems]
