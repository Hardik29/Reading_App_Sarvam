"""Focus music: off at first, follows the scene, softer under the voice, silent outside the reader, never loud."""
from check import PAGE, watch

# Every tone made ahead of time for 14 seconds: [scene, loudest sample, usual loudness] after the first 2 seconds
LEVELS = """Promise.all(Object.keys(AR.music.TONES).map(async (scene) => {
  const ctx = new OfflineAudioContext(1, 22050 * 14, 22050);
  AR.music.layer(ctx, scene).connect(ctx.destination);
  const x = (await ctx.startRendering()).getChannelData(0).slice(44100);
  let top = 0, sum = 0;
  for (const v of x) { top = Math.max(top, Math.abs(v)); sum += v * v; }
  return [scene, top, Math.sqrt(sum / x.length)];
}))"""


def run(browser):
    problems = []
    page = browser.new_page(viewport={"width": 844, "height": 390})   # on its side: the menu must still reach its last row
    page.set_default_timeout(10000)
    watch(page, problems)
    page.goto(PAGE)
    page.wait_for_function("AR.reader.index >= 0")
    page.wait_for_selector("#loading", state="hidden")
    page.keyboard.press("ArrowRight")
    if page.evaluate("AR.music.state().running"):
        problems.append("the music plays before it is turned on")
    for scene, top, usual in page.evaluate(LEVELS):
        if not 0.02 < usual < 0.4 or top > 1.5:   # the music is played at 0.16 of this
            problems.append(f"{scene}: loudness {usual:.3f}, loudest {top:.2f}")
    scenes = page.evaluate("AR.sceneNames.filter((s) => !AR.music.TONES[s])")
    if scenes:
        problems.append(f"no tone for {scenes}")

    page.click("#fontBtn")
    page.click("#musicToggle")
    page.click("#ambToggle", trial=True)   # the last row can be reached
    page.wait_for_function("AR.music.state().running && AR.music.state().volume > 0")
    normal = page.evaluate("AR.music.state().volume")
    page.evaluate("AR.goTo(AR.reader.pages.findIndex((p) => p.scene.scene === 'dark'), false)")
    page.wait_for_function("AR.music.state().scene === 'dark'")
    page.click("#listenBtn")
    page.wait_for_function("(v) => AR.music.state().volume < v / 5 && AR.music.state().highest < 210", arg=normal)
    page.wait_for_function("AR.listen.audio.currentTime > 0 && !AR.listen.audio.paused")
    page.evaluate("AR.listen.audio.pause()")   # as between two paragraphs: the music must not come up
    page.wait_for_timeout(500)
    if page.evaluate("AR.music.state().volume") > normal / 5:
        problems.append("the music comes up between two paragraphs")
    page.click("#listenBtn")
    page.wait_for_function("(v) => AR.music.state().volume === v && AR.music.state().highest > 7000", arg=normal)
    page.evaluate("AR.showView('library')")
    page.wait_for_function("!AR.music.state().running")

    page.reload()   # it is remembered, and starts with the first tap
    page.click("#readBtn")
    page.wait_for_function("AR.music.state().running && AR.music.state().volume > 0")
    page.close()
    return [f"[music] {p}" for p in problems]
