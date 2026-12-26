# Ambient Reading — Living Pages prototype

An illustrated book where the story plays out on a small stage. While you read, Father Brown stands still and only the scene moves gently: clouds, birds and leaves (Flow images for scenes and Father Brown; p5.brush for emotion and surprises). When you turn the page he walks on into the next part of the story, and the landscape and colours change with the scene.

**Story:** "The Absence of Mr Glass" by G. K. Chesterton, from *The Wisdom of Father Brown* (1914). It is public domain, via Project Gutenberg.

## Run it

Open `index.html` in a browser, then press Read. To turn the page, tap the right side, swipe, or press →; to go back, press ←. Press the speaker button to have the story read aloud; the pages turn with the voice. Pick the text (English or Hindi) and the voice in the Aa menu. To read your own TXT or EPUB file, press Add a book in the library; it stays in your browser.

## How it works

| File | What it does |
| --- | --- |
| `data/chesterton-brown.txt` | The original public-domain text |
| `img/` | Flow images for the scenes and Father Brown, cut with `tools/cut_images.py` |
| `tools/build_story.py` | Splits the story into paragraphs, tags where each scene starts, and writes `data/story.js` |
| `data/story.js` | The prepared book: its paragraphs and scene timeline (generated) |
| `js/core/` | Saved settings, the daily streak and bedtime mode |
| `js/reader/` | Library and reader: splits the story into 2-4 minute scenes, fits the text into pages, handles page turns, swipe-up to the next scene, bookmarks and the Aa menu |
| `data/story.hi.js` | The Hindi story, made by `tools/translate_story.py` and corrected by hand |
| `audio/`, `data/voice*.js` | The spoken story and its times, made by `tools/make_voice.py` |
| `js/features/` | Small reader features: Listen, focus music, adding your own book, the "Last time" strip on return, and small surprises (fox, lamp, flock, star) |
| `js/main.js` | Start-up |
| `tests/` | `check.py` automated checks to run before each commit; `screens.py` screenshot capture and compare |
| `js/stage/` | The stage: scenes and Father Brown are Flow images (`img/`), and [p5.brush](https://github.com/acamposuribe/p5.brush) draws the emotion strokes and small surprises on top. Father Brown walks on page turns |
| `vendor/` | p5.js 2.x (LGPL-2.1) and p5.brush (MIT), kept locally so the reader works offline |
| `css/` | Layout and the colours of each scene (`scenes.css`) |
| `design/` | Reference images for the visual style |

To rebuild the story data:

```
python tools/build_story.py data/chesterton-brown.txt data/story.js
```

## Voice and translation (Sarvam AI)

For the story that comes with the app, both are made once on your computer and saved as files, so readers need no key and cost nothing. You need Python 3, ffmpeg and a `.env` file (never committed) with:

```
SARVAM_API_KEY=your key
```

```
python tools/translate_story.py hi     # what is missing in the Hindi text; hand corrections are kept
python tools/make_voice.py hi          # the Hindi voice, about Rs 65 for the whole story
python tools/make_voice.py en          # the English voice
```

Read a new translation before making its voice: the first Hindi version needed about 80 corrections. To add a language, see `docs/superpowers/specs/2026-12-26-languages-design.md`.

### The reader's own books

These are translated and read aloud while you read, by small server functions in `api/`, in the tone of the book (Vercel runs them by itself). The server needs two settings (Vercel: Project, Settings, Environment Variables, then deploy again):

- `SARVAM_API_KEY`: your Sarvam key. It never reaches the browser.
- `ACCESS_CODE`: a code you make up, at least 12 letters. Whoever has it can spend your Sarvam credits; readers type it in the Aa menu.

To try it on your computer, put both in `.env` and run `node --env-file=.env tools/serve.js` (Node 20 or newer).

## Checks before every commit

```
pip install playwright
playwright install chromium
python tests/check.py
```

It opens the reader at phone and laptop sizes and fails if there is a script error, a page overflows, swipe-up scene navigation breaks, or a page turn blocks the page for more than 300 ms.

## Principles

- Book first: switching Living Pages off folds the stage away and leaves a plain book.
- The character stays still while you read and moves only when you turn a page.
- The next page's scene is prepared while you read (the small dot next to the page number). This is where AI-made assets would load later.
- Only the current or past scene is used, so nothing gives away what comes later.
- Motion is switched off if the device asks for reduced motion.

## What to test with readers

Do people keep Living Pages on, and do they read longer with it on?
