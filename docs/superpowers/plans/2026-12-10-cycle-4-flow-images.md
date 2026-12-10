# Cycle 4: Flow images + p5.brush emotion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aathon scene Flow ki tasveeron se dikhein, Father Brown page turn pe chale, aur upar p5.brush har scene ki ek feeling de.

**Architecture:** Tasveerein `#stage` mein saade page layers hain (`js/stage/layers.js`): backdrop, aage ki patti, Father Brown. Unke upar ek transparent p5.brush canvas (`js/stage/stage.js` + `js/stage/emotion.js`) sirf feeling aur surprise banata hai. Run time pe scene painting (`plates.js`) poori hat jaati hai.

**Tech Stack:** plain JS (`window.AR` IIFE), p5.js 2.x + p5.brush, Python Playwright, Pillow + numpy (`tools/cut_images.py`).

**Spec:** `docs/superpowers/specs/2026-12-10-cycle-4-flow-images-design.md`. Sample (owner ne 2026-12-10 ko pasand kiya): `design/flow/sample.html`; look, size aur chaal wahin se lo.

## Global Constraints

- `css/scenes.css` ke rang nahi badlenge. Text layout aur page rhythm wahi.
- Scenes aur Father Brown = Flow images; feeling aur surprises = p5.brush. Koi box, blur, glow nahi. (`.claude/agents/*.md` ki "p5.brush only" line ki jagah yeh rule.)
- App `file://` se chale: image sirf `<img>` ya CSS background; canvas mein load nahi.
- Image limit: backdrop < 300 KB, `img/` total < 3 MB.
- Text contrast >= 4.5:1 har scene mein, light, dark aur bedtime.
- Page turn pe 300 ms se lamba task nahi, **bina GPU ke bhi**.
- Bedtime: motion 1.6x dheema. Reduced motion: koi feeling ya surprise nahi.
- Checks dheele nahi. Plate-painting ke check sirf Task 1 ki list wale hatenge.
- Code aasaan, har file pe "Uses: / Adds:". Code, commits English; reports, board Hinglish.

## Review Focus

1. Ek image file load na ho: kitaab phir bhi khule, us scene mein sirf aasmaan ke rang dikhein (Task 1).
2. Reader tez-tez page palte ya slider se kood jaaye: Father Brown standing pose pe ruke, sahi scene dikhe (Task 1).
3. Window resize ya phone ghumana: backdrop ke kinare khaali na dikhein (Task 1).
4. Feeling ke strokes text ke upar aa jaayein (Task 3).
5. Scene badalte waqt purani feeling nayi scene mein reh jaaye (Task 3).

## Kaun kya karega

Task 1, 3, 4, 5 worker, har ek ke baad reviewer. Task 2 sprint master (browser mein Flow). Researcher saath mein. Ek waqt pe ek worker. Task 1 aur 2 saath chal sakte hain.

---

### Task 1: Image layers, painted plates ki jagah

**Files:**
- Create: `js/stage/layers.js`, `tests/check_images.py`
- Modify: `js/stage/stage.js`, `js/stage/brushes.js` (WORLD), `js/stage/figures.js`, `js/reader/library.js:71-110`, `js/reader/pages.js:105-108`, `css/reader.css`, `index.html`, `tests/check_open.py`, `tests/check_sync.py`, `tests/check_contrast.py`, `tests/check_bedtime.py`, `tests/check_last_time.py`, `tests/check_surprises.py`, `tests/screens.py`
- Delete: `js/stage/plates.js`, `tests/check_paint_jank.py`, `tests/check_rise.py`
- Isi commit mein: sample ki files (`design/flow/`, `img/`, `tools/cut_images.py`)

**Interfaces:**
- Produces `AR.layers`:
  - `load(id) -> Promise<boolean>`: scene ki tasveerein decode hone pe `true`; fail ya 8 s timeout pe `false`. Kabhi reject nahi. Ek scene ek hi baar load hoti hai.
  - `isLoaded(id) -> boolean`: `load` khatam hua (true ya false).
  - `show(id, fadeMs)`: cross-fade. `place(panShare, offsetPx)`: `panShare` 0..1. `pose(name, facing)`: name = `stand | walk-1 | walk-2 | walk-3`, facing = 1 | -1.
- Produces `Stage`: `walk, standAt, setScene, setAmbient, setBedtime, slow, surprise, state, walkLog, walkCount, fit, current, setWaiting` jaise ab hain; `prepare(id, done)` ab `layers.load` hai; `isPainted(ids)` -> `isLoaded(ids)`. Hatenge: `paintFirst, paintRest, paintLog, plate, forget, view`; `state()` se `holding` rahega (load ka intezaar).
- `AR.WORLD`: `GROUND: 535`, `BOTTOM: 560`. Canvas ka view: `scale = stageHeight / 560`, `top = 0`, `left = (600 - stageWidth / scale) / 2` (Father Brown x = 300).

**Tay values (sample se):** backdrop height = `max(stageHeight, stageWidth * 9 / 16)`, neeche chipka, upar mask `transparent -> #000 45%`; patti 13% unchi, page pe 110 px; Father Brown 21% uncha, pair 4.5% upar, beech mein. `panShare = AR.panFor(i).pan / AR.WORLD.PAN_MAX`. Chaal: `walk-1, walk-2, walk-3, walk-2`, har ek turn ka chauthai, phir `stand`. (`brown-walk-4` lagbhag `walk-3` jaisa hai: use nahi.) Walk `requestAnimationFrame` se, aaj wali easing aur beech mein kaatne ka tareeka wahi; turn ka samay `AR.TURN_MS * slow`.

**File naam:** `img/<scene>.webp` aur patti `seafront-near | memory-near | wind-near | twilight-near | room-near | dark-near`; `idea` -> `dark-near`, `release` -> `room-near`. Jo image abhi nahi bani, woh `load` mein `false`.

- [ ] **Step 1: `tests/check_images.py`** likho, `run(browser) -> list[str]`, 390x844 aur 1280x800:
  - har `img/*.webp`: backdrop < 300 KB, total < 3 MB.
  - `seafront.webp` ko `page.route(...).abort()`: 10 s mein `AR.reader.index >= 0`, `#loading` chhupa, script error zero.
  - 100 ms ke antar se 12 baar ArrowRight, phir slider aakhri page: 2 s baad `Stage.state().walking === false`, pose `stand`, `Stage.current()` page ke scene ke barabar.
  - 390x844 -> 844x390 -> 390x844, pehle aur aakhri seafront page pe: backdrop ka left <= stage left, right >= stage right, bottom barabar, top <= stage top.
  - half-page text line (`check_rise.py` ka `LIMIT`) se neeche seafront ka pahaad, upar sirf aasmaan (390x844).
- [ ] **Step 2:** `python tests/check.py` ke helper se sirf yeh check chalao → FAIL (`AR.layers` nahi hai).
- [ ] **Step 3:** `layers.js` aur naya `stage.js` likho; `plates.js`, `drawNear`, `drawHero`, plate queue hatao. Gulls/leaves abhi `AR.particles` se.
- [ ] **Step 4:** Purane checks badlo. Hatao sirf: `check_paint_jank`, `check_rise`, `check_open` ka plate pixel compare aur paintLog, `check_sync` ke `edge_ratio`, `hills_shot`, `fade_pan`, `held_in_fade` (sab plate ke the). `check_surprises` ka long-task limit wapas bina GPU ke browser pe (B-010).
- [ ] **Step 5:** `check_images, check_open, check_sync, check_contrast, check_bedtime, check_surprises` → NO PROBLEMS.
- [ ] **Step 6:** Commit `feat: scenes are Flow image layers, no painting while reading (I-005)`. Sprint master poora `python tests/check.py` chalaye: bina GPU aur GPU ke saath.

### Task 2: Baaki 12 images (sprint master, Flow)

**Files:** Create `design/flow/*.png`, `img/*.webp`; Modify `tools/cut_images.py` (`BACKDROPS` aur `STRIPS` list pe loop, `seafront` jaisa hi)

Flow: Nano Banana 3, x1. Batch se pehle owner ko ginti batao, aur screen pe "0 credits" dekho; 0 na ho toh ruk ke poochho. Ek image ke 2 se zyada retry se pehle poochho. Backdrop 16:9, 2K download. Reference image "Add to prompt" se.

**Har prompt ke aage:** `Hand-painted watercolour storybook illustration, soft paper texture, muted limited colours, Edwardian English seaside, no text, no border.`

| File | Reference | Prompt |
|---|---|---|
| `memory.png` | `seafront` | The same coast and composition as the reference, in pale sea-mist. Upper half plain empty misty sky (#e1e3db to #cfd5cb). Hills #b9c2ba, sea #9fb0a9, houses faded #7e8e86, path #687870. A faint, pale, tall thin man stands far away on the shore. Nothing else added. |
| `wind.png` | `seafront` | The same coast and composition as the reference, on a windy day. Upper half plain empty pale sky (#eef0dc to #e2e6c8). Sea #5b9089 with small white waves, hills #9fbaa8, bushes bent to the right by wind, path #26453b. No people, no birds. |
| `twilight.png` | none | A shabby narrow street of small terraced houses running down to the sea at orange dusk, seen straight on. Upper half plain empty sky (#f2956a to #d9604a). Below it houses #2e2440 with a few lit windows #f3b36b, a strip of sea #3b2f55, a pale low sun #f9c891. Bottom eighth a flat level dark path #1d1828. No people, no animals. |
| `room.png` | none | The inside of a poor Edwardian lodger's room seen straight on, left in a mess: an overturned chair, a tipped small table, playing cards and a broken wine glass on the floor, one window with grey light at the right. Upper half plain empty grey wall (#c3c6c6 to #aeb3b5), nothing on it. Furniture #4c5357. Bottom eighth a flat level floor #34393c. No people, no lamp. |
| `dark.png` | `room` | The same room and composition as the reference, almost night. Upper half plain empty dark blue wall (#1c2a47 to #2e4066). Furniture #131b2e, floor #0d1322, bare black trees outside the window. No lamp, no people. |
| `idea.png` | `room` | The same room and composition as the reference, at night with one small lit oil lamp on the table. Upper half plain empty blue wall (#22335a to #3b4f7a), evenly dark. Warm light #f3c46b only close to the lamp. Floor #0f1628. No people. |
| `release.png` | `room` | The same room and composition as the reference, full of warm lamplight. Upper half plain empty warm wall (#f7b562 to #f08f45). Furniture #5f5a2a, floor #2f3a1c, lit lamp. No people. |
| `memory-near.png` | `seafront-near` | The same strip as the reference in pale misty grey-green (#687870). Everything above it flat plain magenta (#ff00ff). |
| `wind-near.png` | `seafront-near` | The same strip as the reference with all the grass bent to the right by strong wind. Everything above it flat plain magenta (#ff00ff). |
| `twilight-near.png` | none | A long, low, level strip of cobbled kerb with a few short iron bollards (#1d1828), seen straight on, along the bottom fifth of the picture. Everything above it flat plain magenta (#ff00ff), no shadow. No people. |
| `room-near.png` | none | A long, low, level strip of dark floorboards with the edge of a worn rug (#34393c), seen straight on, along the bottom fifth of the picture. Everything above it flat plain magenta (#ff00ff), no shadow. No people. |
| `dark-near.png` | `room-near` | The same strip as the reference in near-black blue (#0d1322). Everything above it flat plain magenta (#ff00ff). |

- [ ] **Step 1:** 12 images banao. Pass tabhi: upar ka aadha khaali; path/floor level; room ke 4 aur coast ke 3 ek hi jagah lagein.
- [ ] **Step 2:** `python tools/cut_images.py` → har backdrop < 300 KB, total < 3 MB.
- [ ] **Step 3:** Task 1 ke baad: `SCENES` in `check_contrast.py` = aathon scene. Chalao. Fail ho toh us image ka retry; sirf bedtime twilight palette ki wajah se fail ho toh owner se poochho.
- [ ] **Step 4:** **Owner ko aathon scene ke phone shots dikhao. Haan ke bina aage nahi.**
- [ ] **Step 5:** Commit `feat: Flow images for all eight scenes (I-005)`.

### Task 3: Feelings aur surprises

**Files:**
- Create: `js/stage/emotion.js`, `tests/check_emotion.py`
- Modify: `js/stage/stage.js`, `js/stage/surprise-art.js`, `js/features/surprises.js`, `index.html`; Delete: `js/stage/figures.js`

**Interfaces:**
- Consumes: `Stage` aur canvas view (Task 1).
- Produces: `AR.emotion = { PLAN, draw(p, pal, scene, t, view) }`; `PLAN[scene] = { on: ms, rest: ms, once: bool }`, t = 0..1. `Stage.state().emotion` = chal rahi scene ka naam ya `null`.

| Scene | on / rest (ms) | Strokes (palette key) |
|---|---|---|
| seafront | 16000 / 6000 | 4 gulls udte hue (`bird`), sample jaisa |
| memory | 8000 / 6000 | 4 dheemi mist lakeerein (`cloud`) |
| wind | 5000 / 3000 | 6 patte (`leaf`) + 3 tez hawa ki lakeerein (`cloud`) |
| twilight | 12000 / 8000 | 5 pakshi ghar ki taraf (`bird`) |
| room | 8000 / 6000 | 10 dhool ke kan khidki ke paas (`win`) |
| dark | 10000, once | charcoal strokes dono kinaron se (`tree`), phir wahin rukein |
| idea | 4000 / 8000 | 5 garam chingari lamp ke paas (`win`) |
| release | 2500, once | entry pe ek baar 16 rangeen chheente (`disc`, `win`, `sea`) |

Ek frame mein 16 se zyada strokes nahi. Har point `y >= view.textBottom + 4`. `rest` mein `noLoop`. Surprises: x Father Brown (300) ke 110 world units ke andar. B-012: mist surprise = 5 chaudi, halki, overlap karti `cloud` rang ki washShape, dheere upar jaati. B-011: bedtime badle toh `AR.surprises.replan()` aage ke pages ke liye, dikh chuke surprise dobara nahi.

- [ ] **Step 1: `tests/check_emotion.py`:** aathon scene ke liye:
  - scene mein 2 s baad `Stage.state().emotion === scene`; agli scene pe jaane ke 2 s baad purana naam nahi.
  - har 500 ms shot: text ke box ke pixels feeling ke saath aur `setAmbient(false)` ke saath barabar (text ke upar kuch nahi bana).
  - `once` scene ke khatam hone ke 1 s baad canvas `isLooping() === false`.
  - reduced motion aur Living Pages off: `emotion === null`.
  - padhte waqt bedtime on: agle surprise ke beech gap 10-12 text pages.
- [ ] **Step 2:** Chalao → FAIL. **Step 3:** Banao. **Step 4:** `check_emotion, check_surprises, check_contrast, check_bugs` → NO PROBLEMS.
- [ ] **Step 5:** Commit `feat: one p5.brush feeling per scene, surprises beside Father Brown (I-005, B-011, B-012)`. Sprint master poora `check.py` bina GPU ke chalaye; page turn > 300 ms ho toh feeling walk ke dauraan ruke (frame waise hi rahe), phir dobara.

### Task 4: Intezaar wali screen (B-009)

**Files:** Modify `js/reader/library.js:71-110`, `js/stage/stage.js`, `css/reader.css`, `index.html:87-95`, `tests/check_open.py`

**Interfaces:** Consumes `AR.layers.load`. Produces: `Stage.setWaiting(on)`: Father Brown ek jagah chalta hai (har pose 160 ms).

Khulte hi pehli scene ki tasveer aur chalta Father Brown; percentage aur meter hat jaate hain, "Opening your book" aur pehli line rehti hai. Pehli scene load hote hi band, koi nakli deri nahi. Uske baad baaki scenes peeche load.

- [ ] **Step 1:** `check_open.py`: `OPEN_LIMIT_MS = 3000`; khulne ke dauraan sabse lamba task < 300 ms (bina GPU); images 2 s late (`page.route` delay) hon toh `#loading` dikhe aur pose badle; load ke 500 ms mein `#loading` chhupa.
- [ ] **Step 2:** FAIL dekho. **Step 3:** Banao. p5 canvas pehla stroke `#loading` band hone ke baad hi kare; shader ka pehla compile phir bhi > 300 ms ho toh NEEDS_CONTEXT.
- [ ] **Step 4:** PASS. Commit `feat: waiting screen shows the scene and opens at once (B-009)`.

### Task 5: Landscape phone (B-008)

**Files:** Modify `css/reader.css`, `js/reader/pagination.js`; Test: `tests/check_bugs.py`

844x390 pe page area bahut chhota hai. Screen 500 px se kam unchi ho toh: `--action-h: 64px`, `PAGE_FILL` 1, tasveer ki teeno layers chhupi (sirf aasmaan ke rang), taaki text tasveer pe na aaye.

- [ ] **Step 1:** `check_bugs.py`: 844x390 pe pehle 10 text pages: `#page` mein kam se kam 4 line, overflow <= 2 px, F7 strip kati nahi.
- [ ] **Step 2:** FAIL. **Step 3:** Theek karo. **Step 4:** PASS, aur 390x844 ke page count pehle jitne.
- [ ] **Step 5:** Commit `fix: landscape phone shows full lines of text (B-008)`.

### Cycle 4 close (sprint master)

- [ ] Poora `python tests/check.py` → `All checks passed.` **bina GPU**, phir `--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist` ke saath (B-010).
- [ ] Reviewer: `tests/screens.py` se aathon scene, phone + laptop, light + dark + bedtime. Researcher: ADHD reader run.
- [ ] Owner shots dekhe aur haan bole.
- [ ] `design/flow/sample.html` aur `design/flow/shots/` hatao (throwaway).
- [ ] `CLAUDE.md` ka Files hissa nayi files ke hisaab se (owner se poochh ke). Board: I-005, B-008..B-012 Done, Cycle 4 retro, Claude Sheet mirror.
- [ ] `sprint` -> `main` merge, `check.py`, push.
