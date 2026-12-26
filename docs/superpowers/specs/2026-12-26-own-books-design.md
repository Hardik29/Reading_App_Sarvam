# Your own books, and a voice in another language (design)

Status: asked for by the owner 2026-12-26 ("option to upload the book", "lang is hindi but the text is english or any language"). Part 1 first, then part 2.

## Part 1 (no server, no cost)
**Your own books**
- "Add a book" in the library takes a TXT or EPUB file in any language that puts spaces between words.
- The book stays in this browser (localStorage). It is never sent anywhere. It has its own place and bookmarks.
- The top card is the book you are reading; the others are listed below it. Your own books can be removed.
- The app cuts the text into pages and scenes itself. The picture changes at a chapter, or after about 2000 words. The eight painted scenes are used in turn, so a picture does not always match the story.

**Voice in another language**
- The Aa menu gets "Voice": the same as the text, English or Hindi. So the page can be English while the voice is Hindi.
- Across languages the place is the share of the paragraph, so pages turn a little less exactly.

## Part 2 (needs a small server on Vercel)
- Translate and read aloud the reader's own books with Sarvam. The key stays on the server.
- It spends the owner's credits, so it asks for an access code.

## Approaches for storing books
- **Picked: localStorage.** Simple, and ready before the first page is drawn. Holds a few novels; when it is full the app says so.
- IndexedDB: more room, but the whole start-up would have to wait for it.
- A server: needs accounts, and people's books would leave their device.

## Not now
PDF (its text often comes out broken), languages without spaces (Chinese, Japanese, Thai), pictures made for each book.
