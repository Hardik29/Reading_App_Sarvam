# Story in other languages (design)

Status: asked for by the owner 2026-12-26 ("add multilingual support", "convert the text into other language"). Hindi first. Branch: sarvam.

## Why
Many readers read more easily in their own language than in 1914 English.

## What it does
- The Aa menu gets a "Language" choice. Picking one shows the story in that language, at the same place in the story.
- The book remembers the choice. Bookmarks and progress move with it.
- The pictures, scenes, Father Brown and the surprises stay the same.
- Listen reads in the chosen language (`audio/<code>/`, `data/voice.<code>.js`).

## Approaches
- **Picked:** each language is made once on the laptop and shipped as a file, `data/story.<code>.js`. No key in the browser, and the text can be read and corrected before readers see it.
- Translating live for each reader: costs money every time, needs a server, and mistakes go straight to readers.
- Sarvam-Translate for the text: fast, but it made Dr Hood and Father Brown women. Sarvam-105B gets a list of who is who, so it is used instead.

## Rules
- One paragraph in English = one paragraph in every language. Scenes are found by paragraph, so they never move.
- The saved place is a word number, so changing language turns it into the same paragraph and the same share of it.
- Hindi: Tiro Devanagari Hindi, line height 1.75, no hyphens (design spike, 2026-12-07).

## Adding a language
Add it to `LANGUAGES` in `tools/translate_story.py` and in `js/core/language.js`, run the tool, read the text. Then add it to `LANGUAGES` in `tools/make_voice.py` and make the voice.

## Not now
Buttons and menus in other languages.
