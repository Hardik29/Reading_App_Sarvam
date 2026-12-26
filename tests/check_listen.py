"""The Listen button: the voice plays, turns the pages, follows the reader, and stops when it should."""
import json
import pathlib

from check import PAGE, watch

ROOT = pathlib.Path(__file__).resolve().parent.parent


def files_check(story_file, voice_file, folder):
    """Every paragraph has a voice file, and its times go up to the last word."""
    def load(name):
        text = (ROOT / "data" / name).read_text(encoding="utf-8")
        return text[text.index("= ") + 2:text.rindex(";")]
    paragraphs = json.loads(load(story_file))["paragraphs"]
    voice = json.loads(load(voice_file))
    problems = []
    if len(voice) != len(paragraphs):
        problems.append(f"{voice_file}: {len(voice)} spoken paragraphs, the story has {len(paragraphs)}")
    for n, marks in enumerate(voice):
        if not (ROOT / folder / f"{n:03}.mp3").exists():
            problems.append(f"{folder}/{n:03}.mp3 is missing")
        if marks[0] != [0, 0] or marks != sorted(marks) or marks[-1][0] != len(paragraphs[n].split(" ")):
            problems.append(f"{voice_file} paragraph {n}: wrong times {marks}")
    return problems


def run(browser):
    problems = files_check("story.js", "voice.js", "audio") + files_check("story.hi.js", "voice.hi.js", "audio/hi")
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(15000)
    watch(page, problems)
    page.add_init_script("localStorage.setItem('ambient-reading', JSON.stringify({started: true, word: 0}))")
    page.goto(PAGE)
    page.click("#readBtn")
    page.wait_for_function("AR.reader.index >= 0", timeout=90000)
    page.wait_for_selector("#loading", state="hidden", timeout=90000)
    index = lambda: page.evaluate("AR.reader.index")
    playing = lambda: page.evaluate("!AR.listen.audio.paused")
    pressed = lambda: page.get_attribute("#listenBtn", "aria-pressed")

    def until(what, js):
        try:
            page.wait_for_function(js, timeout=8000)
        except Exception:
            problems.append(f"{what}: page {index()}, {page.evaluate('[AR.listen.audio.src.slice(-7), AR.listen.audio.currentTime]')}")

    start = index()
    page.click("#listenBtn")
    until("the voice did not start", "AR.listen.audio.currentTime > 0.2")
    if pressed() != "true" or index() != start:
        problems.append(f"after pressing Listen: pressed {pressed()}, page {start} -> {index()}")

    # the voice reaches the next page: the page turns by itself
    page.evaluate("""(() => { const p = AR.reader.pages[AR.reader.index + 1].pieces[0];
      AR.listen.audio.currentTime = AR.listen.timeOf(p.para, p.from) - 0.8; })()""")
    until("the page did not turn with the voice", f"AR.reader.index === {start + 1}")

    # the reader turns the page: the voice goes there too
    page.wait_for_timeout(800)
    page.keyboard.press("ArrowRight")
    until("the voice did not follow the reader", f"""(() => {{ const p = AR.reader.pages[{start + 2}].pieces[0], a = AR.listen.audio;
      return AR.reader.index === {start + 2} && !a.paused && a.src.endsWith(String(p.para).padStart(3, '0') + '.mp3')
        && Math.abs(a.currentTime - AR.listen.timeOf(p.para, p.from)) < 2; }})()""")

    # a new window size makes new pages: the voice goes on
    page.set_viewport_size({"width": 600, "height": 900})
    page.wait_for_timeout(700)
    if not playing() or pressed() != "true":
        problems.append("the voice stopped when the window changed size")

    # the end of a scene: its page shows, then the next scene starts
    page.evaluate("""(() => { const r = AR.reader; window.__hook = r.pages.findIndex((p) => p.type === 'hook');
      AR.goTo(__hook - 1, false); })()""")
    page.wait_for_function("AR.listen.audio.duration > 0 && AR.listen.audio.currentTime > 0 && !AR.listen.audio.paused")
    page.wait_for_timeout(400)
    page.evaluate("AR.listen.audio.currentTime = AR.listen.audio.duration - 0.4")
    until("the scene's last page did not show", "AR.reader.index === __hook")
    until("the next scene did not start", "AR.reader.index === __hook + 1 && !AR.listen.audio.paused")

    # pressing again stops; so does leaving the book
    page.click("#listenBtn")
    page.wait_for_timeout(200)
    if playing() or pressed() != "false":
        problems.append("pressing Listen again did not stop the voice")
    page.click("#listenBtn")
    until("the voice did not start again", "!AR.listen.audio.paused")
    page.click("#read [data-go=library]")
    page.wait_for_timeout(200)
    if playing() or pressed() != "false":
        problems.append("the voice went on after leaving the book")

    # stopping during the wait at the end of a scene: nothing starts later
    page.click("#readBtn")
    page.wait_for_function("AR.reader.index >= 0")
    page.evaluate("AR.goTo(__hook, false)")
    page.click("#listenBtn")
    page.wait_for_timeout(500)
    page.click("#listenBtn")
    page.wait_for_timeout(3500)
    if playing() or index() != page.evaluate("__hook"):
        problems.append("the voice started after it was stopped at the end of a scene")
    page.close()
    return [f"[listen] {p}" for p in problems]
