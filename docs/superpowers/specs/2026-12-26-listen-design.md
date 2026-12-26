# Listen button (design)

Status: picked by the owner 2026-12-26 ("Pehle Suno button", English first, Hindi later). Branch: sarvam.

## Why
The owner wants Sarvam AI in the app. Listening lets a tired reader follow the story while the pages turn by themselves.

## What it does
- A speaker button in the reader's top bar. Tap: the story is read aloud from the page you are on. Tap again: it stops.
- The page turns by itself when the voice reaches it, and Father Brown walks as usual.
- If you turn the page yourself, the voice jumps to that page.
- At the end of a scene the "scene complete" page shows for 3 seconds, then the next scene starts.
- Leaving the reader stops the voice.

## Approaches
- **Picked:** the voice is made once on the laptop (`tools/make_voice.py`) and saved as MP3 files. No key in the browser, no server, no cost per reader.
- A live call to Sarvam for each reader: needs a server and costs money every time.
- The browser's own voice: free, but sounds different on every phone.

## Files
- `tools/make_voice.py`: Bulbul v4 Flash. Splits paragraphs at sentence ends, so there are no cuts inside a sentence.
- `audio/<paragraph>.mp3` and `data/voice.js` (when each piece of text starts, in seconds).
- `js/features/listen.js`: the button and the page turning.

Inside one piece the word position is estimated from the letters, so a page can turn slightly early or late.

## Not now
Hindi, speed control, highlighting words.
