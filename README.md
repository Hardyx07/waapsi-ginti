# Waapsi Ginti · वापसी गिनती

**A voice tally for wedding tent-house crews.** *Ginti bolo, chinta chhodo.*

After a wedding, the crew carries chairs, tables, plates and mattresses back onto
the tempo in batches, late at night, in the dark and the noise. The supervisor
holds one big button and speaks, in Hindi or Hinglish:

> "Bees kursiyan aur, unmein se ek tooti hai."

The app logs 20 chairs with 1 broken and says it back in Hindi: *"20 कुर्सी जोड़े,
1 टूटी। कुर्सी अब तक 78।"* Before the truck leaves he asks *"kya reh gaya?"* and
hears exactly what is still at the venue. At the end the owner gets an
item-by-item summary on WhatsApp.

Built for the "India Runs on Voice" hackathon (Scaler × Wispr Flow), Round 2,
Small business track.

## Run it (one command)

```bash
docker compose up --build
```

Open **http://localhost:3000**. No `.env` and no API keys are needed: the app
starts with a sample booking, *शर्मा जी की शादी*, ready to count.

Without Docker (Node 20+):

```bash
cd web && npm install && npm run build && cd ..
cp -r web/dist server/public            # Windows: xcopy /E /I web\dist server\public
cd server && npm install && npm start   # http://localhost:3000
```

For development, run `npm start` in `server/` and `npm run dev` in `web/`
(Vite proxies `/api` to port 3000).

> **Microphone needs HTTPS or localhost.** Browsers only allow the mic on secure
> origins. `http://localhost:3000` works; to try it on a phone, use an HTTPS
> tunnel or deploy (e.g. Render). Typing always works.

## Hosted versions

- **Netlify (full version, with keys):** connect this repo on Netlify; `netlify.toml`
  builds `web/` and serves the API from `netlify/functions/api.mjs` (same code as the
  Docker server, `server/api.js`). Add `GEMINI_API_KEY`, `GEMINI_MODEL`,
  `DEEPGRAM_API_KEY` under *Site configuration → Environment variables*; they are
  only read by the function, never sent to the browser.
- **GitHub Pages (no-key version):** https://hardyx07.github.io/waapsi-ginti/ —
  static only, so it runs on browser speech recognition + rules + typing.

## API keys are optional

Copy `.env.example` to `.env` and fill in what you have. Each key unlocks one layer;
nothing breaks without it. The status bar at the top of the count screen shows
what's active ("key not set" when a key is missing).

| Key | Unlocks | Without it |
|---|---|---|
| `DEEPGRAM_API_KEY` | Deepgram Nova-3 Hindi speech-to-text, with the booking's item names sent as key terms | The phone browser's own speech recognition (Chrome, `hi-IN`) |
| `GEMINI_API_KEY` | Gemini reads every spoken/typed sentence first, with the booking's numbers and recent talk (`GEMINI_MODEL`, default `gemini-3.5-flash-lite`) | The offline rule parser reads it instead |
| `WISPR_API_KEY` | Wispr Flow as the speech engine (takes priority over Deepgram) | Deepgram or browser |

Keys stay on the server. The browser only ever sees `/api/config`, which returns
names and booleans like `{"stt":"deepgram","llm":true}`.

**Wispr Flow status:** Wispr's API is approval-only and we don't have access yet.
The adapter in `server/stt.js` follows the public docs (POST
`platform-api.wisprflow.ai/api/v1/dash/api`, base64 16 kHz WAV, `language: ["hi","en"]`,
item names as `dictionary_context`) but is **untested**. It switches on as soon as
`WISPR_API_KEY` is set.

## How voice works, and its fallbacks

```
hold button ──► record (MediaRecorder + loudness meter)
                 │ too quiet? ──► "आवाज़ साफ़ नहीं आई, दोबारा बोलिए।" (nothing saved)
                 ▼
             16 kHz mono WAV ──► /api/stt ──► Wispr │ Deepgram
                 │ no server key, or the call failed
                 ▼
             browser SpeechRecognition (hi-IN, start on press, stop on release)
                 │ not supported / mic refused
                 ▼
             typed input (always visible under the mic)
```

Replies are spoken with the phone's built-in Hindi voice (`speechSynthesis`). With
no Hindi voice, the reply stays on screen in big text and a short beep plays.

## How a sentence becomes a number

```
speech (Deepgram: best guess + 2 alternatives + unsure words)
   │
   ├─ online + Gemini key ──► /api/parse (kind: agent)
   │     Gemini sees: the sentence, the alternatives, every item's
   │     गया/आया/बाकी/टूटा, the last 4 exchanges, the open question,
   │     and a sound-alike list (dairy → दरी, cursive → कुर्सी, saath vs saat).
   │     It returns ONE action: add / correct / undo / set_out / add_item /
   │     all_back / status / close / pick ("13 या 30?") / noise …
   │     Cross-check: the rule parser reads the same sentence; if the numbers
   │     differ, or Gemini says confidence = low, the app reads back "सही है?".
   │
   └─ offline, no key, or Gemini fails ──► rule parser (parser/*.js, pure, free)
                 ▼
             guard checks in code (engine.js): missing number? unknown item?
             more back than went out? more broken than counted?
                 │ ok                       │ unsure ──► ask, with big buttons
                 ▼
             append-only event log (IndexedDB) ──► tally.js ──► grid + Hindi reply
```

- **AI never calculates or stores a number.** Gemini picks an action and the
  numbers that were said; it goes through the same guards, questions and undo as
  the rule parser. Haan/nahi and button presses skip Gemini (instant). The parser
  and Gemini only *extract*
  entries ("20 kursi, 1 broken"). Totals come only from `tally.js`, which replays
  the event log.
- The log is **append-only**: corrections ("nahi, pichhla atthara tha") and undo
  ("pichhla hatao") are new events that point at an earlier batch. Nothing is
  edited or deleted, so the history is always explainable.
- Replies are fixed Devanagari templates (`replies.js`) filled from the tally, so
  the app never says a number the log doesn't hold.

The parser understands Hindi number words 1–100 in Roman and Devanagari (with
common spelling variants), `dedh`, `dhai`, `saadhe/sawa/paune X`, `darjan`, `sau`,
`hazaar`, English numbers, and English words that Hindi speech engines write in
Devanagari ("चेयर्स", "टेबल्स"). "do" is 2 only when it's followed by an item or
a multiplier; otherwise it's the verb ("jod do").

### What you can say

| Say | Does |
|---|---|
| `bees kursiyan aur, unmein se ek tooti hai` | +20 chairs, 1 broken |
| `das table aur pachaas plate` | +10 tables, +50 plates (one entry) |
| `dhai darjan gilaas` · `dedh sau plate` | +30 glasses · +150 plates |
| `nahi, pichhla atthara tha` | corrects the last entry to 18 |
| `pichhla hatao` | undoes the last entry |
| `kursi` | asks "कितनी कुर्सी?"; then just say `pandrah` |
| `das shamiyana` | "not in this booking", shows one button per item |
| `kya reh gaya?` | reads out what's missing or broken; missing rows turn red |
| `booking band karo` | asks to confirm if things are missing, then closes |
| `dari bhi add karo, 20 gayi thi` | adds an item to this booking (any word works as a custom item), after a हाँ |
| `kursi 120 gayi thi` | fixes how many went out, after a हाँ |
| `baaki sab aa gaya` · `baaki sab kursi aa gayi` | everything (or one item) still out came back, after a हाँ |
| `kursi kitni baaki?` | answers for one item only |
| `phir se bolo` | repeats the last reply (loud venue) |
| `booking kholo` | reopens a closed booking |
| *(home screen)* `Verma ji ki shaadi, sau kursi, das table` | creates a booking by voice: read back, then हाँ |

Every change to the booking is a new entry in the same append-only log, so
`pichhla hatao` undoes an added item or a fixed count too.

### Day and night

Light (sunlight) and dark (night) themes. **Auto** follows the phone; the
sun/moon button in every header switches Auto → Light → Dark and is remembered.
All colours live in `web/src/tokens.css`; `tests/contrast.test.js` fails the
build if counts or replies drop below 7:1 contrast (other text 4.5:1) in either
theme. Fonts (Mukta, Noto Sans Devanagari) are bundled, so they work offline.

## Test page and tests

- **http://localhost:3000/test** runs every test case in the browser, with no mic
  and no keys, and shows expected vs actual for each check.
- `cd web && npm test`: the same cases (`web/src/testcases.js`) plus number-word
  tests, under `node --test`.
- `cd server && npm test`: AI output validation, and a check that config never
  exposes keys.
- `cd demo && npm install && node smoke.mjs http://localhost:3000`: Playwright runs
  the whole demo flow on a 390×844 phone viewport using the typed input and checks
  grid numbers and replies.

## Layout

```
server/            Node 20 + Express (ESM): static app + API
  index.js         routes, static files, SPA fallback
  config.js        which providers are on (never exposes keys)
  stt.js           Deepgram + Wispr adapters
  llm.js           Gemini agent prompt (context, sound-alikes, actions) + validation
web/               Vite + React (plain JS) + Dexie (IndexedDB)
  src/parser/      normalize, numbers, items, lexicon, parse (pure)
  src/engine.js    one utterance -> new events + reply (guards live here)
  src/tally.js     the only place totals are computed
  src/replies.js   Devanagari reply templates
  src/testcases.js shared by npm test and /test
  src/voice/       recorder (WAV + loudness), stt chain, tts
  src/screens/     Bookings, NewBooking, PackUp, Summary, TestPage
demo/              Playwright scripts: smoke test, voice check, demo video recorder
deck/              pitch deck (HTML -> PDF)
docs/              spec, decisions, progress
```

Data stays on the phone (IndexedDB). There are no accounts and no server database.

## Demo video and screenshots

The draft video is recorded from the running app by a script, so it can be
re-made after any change:

```bash
docker compose up --build -d                 # the app on :3000 (with your keys, if any)
cd server && PORT=3300 node index.js &       # optional: a no-key copy for the "key not set" shot
cd demo && npm install && npx playwright install chromium
node record.mjs                              # -> demo/out/waapsi-ginti-draft.mp4, narration.md, shots/
```

It drives the app with the typed input on a 390×844 phone viewport, injects
caption bars from outside the app (the app code isn't changed), captures frames
with Chrome's screencast at 2×, and encodes a 720×1280 MP4 with ffmpeg
(`ffmpeg-static`). `narration.md` gets the voiceover script with the real
timestamps. Cards live in `demo/cards/`.
