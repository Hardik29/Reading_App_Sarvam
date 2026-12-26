"""The reader's own books translated and read aloud, with the real server code (tools/serve.js) and a pretend Sarvam."""
import base64
import http.server
import json
import os
import pathlib
import subprocess
import threading
import time
import urllib.error
import urllib.request

from check import watch
from check_books import opened, txt

ROOT = pathlib.Path(__file__).resolve().parent.parent
CODE = "test-code-for-checks"
MP3 = (ROOT / "audio" / "000.mp3").read_bytes()
SOUND = MP3[MP3.index(MP3[MP3.index(b"\xff\xf3"):][:2], 5000):][:18000]   # about 3 seconds from the middle, without the header that gives the length


class Sarvam(http.server.BaseHTTPRequestHandler):
    """Translates "x" to "<language> x" and reads everything as the same 3 seconds."""
    calls = []
    join_lines = False   # answer with the wrong number of lines

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        body["key"] = self.headers["api-subscription-key"]
        Sarvam.calls.append(body)
        rules = body["messages"][0]["content"] if "messages" in body else ""
        if "how a narrator should read a whole book" in rules:
            answer = {"choices": [{"finish_reason": "stop", "message": {"content": "A funny detective story.\nMystery"}}]}
        elif "help a narrator" in rules:   # every second paragraph is tense, one answer is nonsense
            moods = ["calm", "tense"] * 6
            lines = [f"{n + 1} {moods[n]}" for n in range(body["messages"][1]["content"].count("\n") + 1)]
            answer = {"choices": [{"finish_reason": "stop", "message": {"content": "\n".join(lines) + "\n99 purple"}}]}
        elif "messages" in body:
            lines = body["messages"][-1]["content"].split("\n")
            language = body["messages"][0]["content"].split("into ")[1].split(" ")[0]
            text = (" " if Sarvam.join_lines else "\n").join(f"{language} {x}" for x in lines)
            answer = {"choices": [{"finish_reason": "stop", "message": {"content": text}}]}
        else:
            answer = {"audios": [base64.b64encode(SOUND).decode()]}
        data = json.dumps(answer).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args):
        pass


def post(url, body):
    request = urllib.request.Request(url, json.dumps(body).encode(), {"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=10) as reply:
            return reply.status, reply.read()
    except urllib.error.HTTPError as error:
        return error.code, error.read()


def run(browser):
    problems = []
    Sarvam.calls = []
    Sarvam.join_lines = False
    fake = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Sarvam)
    threading.Thread(target=fake.serve_forever, daemon=True).start()
    env = {**os.environ, "SARVAM_API_KEY": "pretend-key", "ACCESS_CODE": CODE, "SARVAM_URL": f"http://127.0.0.1:{fake.server_port}"}
    server = subprocess.Popen(["node", str(ROOT / "tools" / "serve.js"), "0"], env=env, stdout=subprocess.PIPE, text=True)
    try:
        url = server.stdout.readline().strip()
        check_server(url, problems)
        check_reader(browser, url, problems)
    finally:
        server.kill()
        fake.shutdown()
    return [f"[translate] {p}" for p in problems]


def check_server(url, problems):
    ok = {"code": CODE, "lang": "hi", "texts": ["One.", "Two."]}
    for name, path, body, status in (
        ("wrong code", "translate", {**ok, "code": "x"}, 401), ("no code", "speak", {"lang": "hi", "text": "x"}, 401),
        ("odd language", "translate", {**ok, "lang": "constructor"}, 400), ("no texts", "translate", {**ok, "texts": []}, 400),
        ("too long", "translate", {**ok, "texts": ["a" * 7000]}, 413), ("odd tone", "speak", {**ok, "text": "x", "book": "purple"}, 400), ("too long to read", "speak", {**ok, "text": "a" * 1001}, 413),
    ):
        got = post(url + "api/" + path, body)[0]
        if got != status:
            problems.append(f"server, {name}: {got} instead of {status}")
    if Sarvam.calls:
        problems.append("a refused request still reached Sarvam")
    if post(url + ".env", {})[0] != 404:
        problems.append("tools/serve.js gives away .env")
    Sarvam.join_lines = True   # then every paragraph is sent on its own
    status, answer = post(url + "api/translate", ok)
    Sarvam.join_lines = False
    if json.loads(answer).get("texts") != ["Hindi One.", "Hindi Two."]:
        problems.append(f"lines that do not match: {status} {answer[:200]}")
    if Sarvam.calls[-1]["key"] != "pretend-key" or b"pretend-key" in answer:
        problems.append("the key is not used, or is given away")


def check_reader(browser, url, problems):
    def expect(what, ok, seen=""):
        if not ok:
            problems.append(f"{what} {seen}")
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(10000)
    watch(page, problems)
    translated = "(p) => AR.words[p][0] === 'Hindi'"
    page.goto(url)
    opened(page)
    expect("the access code shows for the story that comes with the app", page.evaluate("codeRow.hidden && aiNote.hidden"))
    page.click("#read [data-go=library]")
    with page.expect_navigation():
        page.set_input_files("#addFile", {"name": "test.txt", "mimeType": "text/plain", "buffer": txt()})
    opened(page)
    expect("the language is not found:", page.evaluate("AR.language.original") == "en")
    page.evaluate("AR.goTo(AR.reader.pages.findIndex((p) => p.pieces && p.pieces[0].para === 6 && p.pieces[0].from > 0), false)")
    page.click("#markBtn")
    page.evaluate("AR.menu.setFontSize(24); AR.openReader()")
    expect("a bookmark is gone at another text size", page.evaluate("AR.reader.pages.some((p, i) => AR.marksOn(i).length === 1)"))
    page.evaluate("AR.menu.setFontSize(0); AR.openReader()")

    # Hindi, without a code: the menu opens and asks for it, and nothing is sent
    calls = len(Sarvam.calls)
    page.click("#fontBtn")
    with page.expect_navigation():
        page.select_option("#langSelect", "hi")
    opened(page)
    page.wait_for_function("!fontMenu.hidden && aiNote.textContent.includes('access code')")
    expect("sent without a code", len(Sarvam.calls) == calls)
    page.fill("#codeInput", CODE)
    page.keyboard.press("Tab")
    page.wait_for_function(translated, arg=6)
    page.wait_for_function("page.getAttribute('aria-busy') === 'false'")
    page.wait_for_timeout(600)
    seen = page.evaluate("""({ first: AR.words[0][0], last: AR.words[51][0], para: AR.reader.pages[AR.reader.index].pieces[0].para, shown: page.innerText.length,
      total: AR.totalWords === AR.words.flat().length, marked: markBtn.getAttribute('aria-pressed'), scenes: AR.scenes.length, note: aiNote.textContent })""")
    expect("only the part around the page is translated:", seen["first"] == "CHAPTER" and seen["last"] != "Hindi", seen)
    expect("the place, the word count or the bookmark is lost:", seen["para"] == 6 and seen["total"] and page.evaluate("AR.reader.pages.filter((p, i) => AR.marksOn(i).length).map((p) => p.pieces[0].para).join()") == "6", seen)
    expect("the paragraphs before are not sent along", any(len(c.get("messages", [])) > 2 for c in Sarvam.calls))

    # what is translated stays; the next part comes while reading; pages made again are the same as pages made new
    page.reload()
    page.click("#readBtn")
    opened(page)
    expect("the translation is gone after a reload", page.evaluate(translated, 6))
    page.evaluate("AR.goTo(AR.reader.pages.findIndex((p) => p.pieces && p.pieces[0].para === 30), false)")
    page.wait_for_function(translated, arg=32)
    page.wait_for_function("page.getAttribute('aria-busy') === 'false'")
    page.wait_for_timeout(600)
    same = page.evaluate("""(() => { const text = () => JSON.stringify(AR.reader.pages.map((p) => [p.type, p.pieces, p.word, p.ep]));
      const a = text(), size = AR.settings.fontSize; AR.menu.setFontSize(25); AR.openReader(); AR.menu.setFontSize(size); AR.openReader(); return a === text(); })()""")
    expect("the pages made from kept scenes are wrong", same)

    # Listen: Hindi text, then an English voice over the Hindi text
    page.evaluate("fontMenu.hidden = true")
    page.click("#listenBtn")
    page.wait_for_function("AR.listen.audio.src.startsWith('blob:') && AR.listen.audio.currentTime > 0.3")
    start = page.evaluate("AR.reader.index")
    page.wait_for_function("(i) => AR.reader.index >= i + 2", arg=start, timeout=30000)   # the voice turns the pages
    page.click("#listenBtn")
    expect("the voice goes on after Listen is off", page.evaluate("AR.listen.audio.paused"))
    spoken = [c["text"] for c in Sarvam.calls if "speaker" in c]
    expect("the voice does not read the Hindi text:", any(t.startswith("Hindi") for t in spoken) and all(c["target_language_code"] == "hi-IN" for c in Sarvam.calls if "speaker" in c))
    # one narrator and one tone for the whole book; the paragraphs only move a little around it
    said = [c for c in Sarvam.calls if "speaker" in c]
    expect("the tone of the book is not used or not shown:", page.evaluate("[AR.books.entry.tone, toneName.textContent, toneRow.hidden]") == ["mystery", "Mystery", False]
           and {c["speaker"] for c in said} == {"mukul_hi_suspense"}, {c["speaker"] for c in said})
    pitches = {c["pitch"] for c in said}
    expect("the paragraphs all sound the same, or too different:", len(pitches) > 1 and max(pitches) - min(pitches) <= 0.08, pitches)
    expect("the speed is wrong:", 0.9 < page.evaluate("AR.listen.audio.defaultPlaybackRate") < 1, page.evaluate("AR.listen.audio.defaultPlaybackRate"))
    asked = [c["messages"][0]["content"] for c in Sarvam.calls if "messages" in c]
    expect("the tone of the book is asked for more than once", sum("how a narrator should read a whole book" in x for x in asked) == 1)
    page.evaluate("(i) => AR.goTo(i, false)", start)
    page.click("#listenBtn")
    page.wait_for_function("AR.listen.audio.src.startsWith('blob:') && AR.listen.audio.currentTime > 0.3")
    page.click("#listenBtn")
    again = [c["text"] for c in Sarvam.calls if "speaker" in c]
    expect("a piece is made twice", len(again) == len(set(again)), len(again) - len(set(again)))
    page.click("#fontBtn")
    with page.expect_navigation():
        page.select_option("#voiceSelect", "en")
    opened(page)
    page.click("#listenBtn")
    page.wait_for_function("AR.listen.audio.src.startsWith('blob:') && AR.listen.audio.currentTime > 0.3")
    page.click("#listenBtn")
    last = [c for c in Sarvam.calls if "speaker" in c][-1]
    expect("the English voice does not read the original:", last["target_language_code"] == "en-IN" and not last["text"].startswith("Hindi"), last["text"][:40])

    # removing the book removes its translations and its voice too
    page.click("#read [data-go=library]")
    with page.expect_navigation():
        page.click("#otherBooks .other-open")
    opened(page)
    page.click("#read [data-go=library]")
    page.once("dialog", lambda d: d.accept())
    page.click("#otherBooks .other-remove")
    page.wait_for_timeout(500)
    left = page.evaluate("caches.open('ambient-voice').then((c) => c.keys()).then((k) => k.length + Object.keys(localStorage).filter((x) => x.startsWith('ambient-book-')).length)")
    expect("something of a removed book stays:", left == 0, left)
    page.close()
