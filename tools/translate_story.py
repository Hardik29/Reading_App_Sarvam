"""Translate the story with Sarvam-105B: data/story.<code>.js.

    python tools/translate_story.py hi            translate what is missing
    python tools/translate_story.py hi 5 12       translate paragraphs 5 and 12 again

Text already in the file is kept, so corrections made there by hand stay. Needs SARVAM_API_KEY in .env.
"""
import json
import pathlib
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from make_voice import api_key

ROOT = pathlib.Path(__file__).resolve().parent.parent
# code: (name for the prompt, how the names are spelled)
LANGUAGES = {
    "hi": ("Hindi (Devanagari)", "डॉ॰ ओरियन हुड, फादर ब्राउन, मैगी मैकनैब, श्रीमती मैकनैब, जेम्स टॉडहंटर, मिस्टर ग्लास, स्कारबोरो"),
}
RULES = """You translate a 1914 English detective story by G. K. Chesterton into {language} for ordinary adult readers.
Write natural, literary but easy {language}, the way a good novelist in that language would.
Translate every sentence; add nothing, leave nothing out, explain nothing.
Characters: Dr Orion Hood (man, criminologist), Father Brown (man, a small Catholic priest), Maggie MacNab (young woman),
Mrs MacNab (her mother, a widow), James Todhunter (young man, the lodger), Mr Glass (man).
Dr Hood and Father Brown address each other politely and formally.
Spell the names like this: {names}. Use the full name only where the English does.
Reply with the translation only."""
LABEL_RULES = "Translate this English book title, name or short scene label into {language}. Reply with only the short translation, on one line."


def load(name):
    path = ROOT / "data" / name
    if not path.exists():
        return {}
    text = path.read_text(encoding="utf-8")
    return json.loads(text[text.index("{"):text.rindex(";")])


def tidy(text):
    """One line, curly quotes."""
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r'(^|[\s(\u2014\u2018])"', "\\1\u201c", text).replace('"', "\u201d")
    return re.sub(r"(^|[\s(\u2014\u201c])'", "\\1\u2018", text).replace("'", "\u2019")


def translate(text, before, rules, key):
    """before = [(English, translation)] of the paragraphs just before, so it knows who is speaking."""
    messages = [{"role": "system", "content": rules}]
    for english, translated in before + [(text, None)]:
        messages.append({"role": "user", "content": english})
        if translated:
            messages.append({"role": "assistant", "content": translated})
    body = {"model": "sarvam-105b", "temperature": 0.2, "max_tokens": 4000, "reasoning_effort": None, "messages": messages}
    request = urllib.request.Request("https://api.sarvam.ai/v1/chat/completions", json.dumps(body).encode(),
                                     {"Content-Type": "application/json", "User-Agent": "python-client", "api-subscription-key": key})
    for wait in (5, 20, 60, 0):
        try:
            with urllib.request.urlopen(request, timeout=120) as reply:
                answer = json.load(reply)["choices"][0]
            break
        except urllib.error.HTTPError as error:
            if error.code not in (429, 500, 503) or not wait:
                raise SystemExit(f"Sarvam error {error.code}: {error.read().decode(errors='replace')[:400]}")
            time.sleep(wait)
    if answer["finish_reason"] != "stop":
        raise SystemExit(f"cut short: {text[:60]}")
    return tidy(answer["message"]["content"])


def main():
    code, again = sys.argv[1], {int(n) for n in sys.argv[2:]}
    language, names = LANGUAGES[code]
    rules, short_rules, key = RULES.format(language=language, names=names), LABEL_RULES.format(language=language), api_key()
    story, done = load("story.js"), load(f"story.{code}.js")

    def all_of(name, english):
        """Translates what is missing, in 6 runs side by side; inside a run each paragraph sees the two before it."""
        out = list(done.get(name) or [None] * len(english))
        if name == "paragraphs":
            for n in again:
                out[n] = None

        def run(numbers):
            for n in numbers:
                if not out[n]:
                    before = [(english[k], out[k]) for k in range(max(0, n - 2), n) if out[k]] if name == "paragraphs" else []
                    out[n] = translate(english[n], before, rules if name == "paragraphs" else short_rules, key)
        size = -(-len(english) // 6)
        with ThreadPoolExecutor(6) as pool:
            list(pool.map(run, [range(k, min(k + size, len(english))) for k in range(0, len(english), size)]))
        return out

    out = {
        "head": all_of("head", [story["title"], story["author"], "The Wisdom of Father Brown"]),   # title, author, book
        "labels": all_of("labels", [t["label"] for t in story["timeline"]]),
        "paragraphs": all_of("paragraphs", story["paragraphs"]),
    }
    (ROOT / "data" / f"story.{code}.js").write_text(
        "// Made by tools/translate_story.py. Corrections by hand are kept when it runs again.\n"
        "window.TRANSLATION = " + json.dumps(out, ensure_ascii=False, indent=1) + ";\n", encoding="utf-8")

    # things worth a look
    for n, (en, text) in enumerate(zip(story["paragraphs"], out["paragraphs"])):
        if re.search("[A-Za-z]", text):
            print(f"{n}: English letters left: {re.findall('[A-Za-z]+', text)}")
        if not 0.6 < len(text) / len(en) < 1.5:
            print(f"{n}: length {len(en)} -> {len(text)}")
        if text.count("“") != text.count("”") or ("“" in en) != ("“" in text):
            print(f"{n}: quotation marks")
    print(f"{len(out['paragraphs'])} paragraphs -> data/story.{code}.js")


if __name__ == "__main__":
    main()
