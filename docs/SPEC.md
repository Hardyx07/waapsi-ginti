# Waapsi Ginti — app spec

Voice tally for wedding tent-house crews. After a wedding, workers carry chairs,
tables, plates and mattresses to the tempo. The supervisor holds one button and
speaks counts in Hindi/Hinglish ("bees kursiyan aur, unmein se ek tooti hai").
The app logs it, speaks it back, answers "kya reh gaya?" before the truck leaves,
and produces a WhatsApp summary for the owner.

Users: tent-house supervisors with mid-range Android phones. Late night, dark,
loud (generators, DJ teardown). Hindi mixed with English; Rajasthani, Haryanvi,
Bhojpuri accents; Hindi number words (dhai, saadhe, darjan). Many don't read
English comfortably. Weak venue internet.

## Hard rules (submission fails without these)
- `docker compose up --build` from a fresh clone serves the app at
  http://localhost:3000 and shows the bookings screen.
- Starts with NO .env file and NO keys. Missing keys show "key not set" in the
  status bar; app still works via browser speech + rule parser + typing.
- Commit .env.example with placeholders. .env in .gitignore.
- Plain JavaScript, no TypeScript. Minimal dependencies.

## Stack and layout
server/  Node 20 + Express (ESM). Serves web build from server/public + API.
  index.js   routes, static, SPA fallback for non-/api paths, PORT env (3000)
  stt.js     deepgram adapter; wispr adapter (nice-to-have)
  llm.js     Gemini fallback parser
web/     Vite + React (JS, ESM, "type":"module"). Dexie for IndexedDB.
  src/db.js               Dexie schema + seed
  src/tally.js            pure functions: totals from event log
  src/parser/numbers.js   number words
  src/parser/items.js     item aliases
  src/parser/parse.js     transcript -> { events, needs, unclear } (pure)
  src/replies.js          Devanagari reply templates
  src/testcases.js        shared test cases (used by npm test AND /test page)
  src/voice/recorder.js   hold-to-talk + RMS volume check + WAV conversion
  src/voice/stt.js        provider chain
  src/voice/tts.js        speechSynthesis hi-IN; fallback big text + beep
  src/screens/ Bookings.jsx NewBooking.jsx PackUp.jsx Summary.jsx TestPage.jsx
  tests/parser.test.js    node --test, runs testcases.js
Vite dev server proxies /api to http://localhost:3000.

### Dockerfile (root)
  FROM node:20-alpine AS web
  WORKDIR /app/web
  COPY web/package*.json ./
  RUN npm install
  COPY web/ ./
  RUN npm run build
  FROM node:20-alpine
  WORKDIR /app/server
  COPY server/package*.json ./
  RUN npm install --omit=dev
  COPY server/ ./
  COPY --from=web /app/web/dist ./public
  ENV PORT=3000
  EXPOSE 3000
  CMD ["node", "index.js"]
Add a .dockerignore (node_modules, dist, .env, .git, demo/out, deck/out).

### docker-compose.yml (root) — no env_file, so a missing .env never errors
  services:
    app:
      build: .
      ports:
        - "3000:3000"
      environment:
        - PORT=3000
        - GEMINI_API_KEY=${GEMINI_API_KEY:-}
        - GEMINI_MODEL=${GEMINI_MODEL:-gemini-2.5-flash}
        - DEEPGRAM_API_KEY=${DEEPGRAM_API_KEY:-}
        - DEEPGRAM_MODEL=${DEEPGRAM_MODEL:-nova-3}
        - DEEPGRAM_LANGUAGE=${DEEPGRAM_LANGUAGE:-hi}
        - WISPR_API_KEY=${WISPR_API_KEY:-}

### .env.example
  GEMINI_API_KEY=your-gemini-key-here
  GEMINI_MODEL=gemini-2.5-flash
  DEEPGRAM_API_KEY=your-deepgram-key-here
  DEEPGRAM_MODEL=nova-3
  DEEPGRAM_LANGUAGE=hi
  WISPR_API_KEY=

## API (server)
GET  /api/config -> { stt: "wispr"|"deepgram"|"browser", llm: bool }
     Booleans/names only. Never send keys to the client.
POST /api/stt  body: audio/wav (16 kHz mono). Query: items=kursi,table,...
     Uses wispr if WISPR_API_KEY, else deepgram if DEEPGRAM_API_KEY, else
     400 {error:"key not set"}.
     Deepgram: POST https://api.deepgram.com/v1/listen?model=...&language=...
     header "Authorization: Token <key>", Content-Type audio/wav.
     Add keyterm prompting with the item names if Deepgram accepts it for the
     model/language; if it errors, drop it. Return { transcript }.
     Wispr (nice-to-have): Wispr Flow API is approval-only. Implement the REST
     transcribe call from https://api-docs.wisprflow.ai (REST with API key auth;
     audio as base64 16 kHz PCM WAV; language ["hi","en"]; pass item names as
     dictionary context). Off unless WISPR_API_KEY is set. Untested is OK — say
     so in README.
POST /api/parse { transcript, items:[{id, names:[...]}] } -> { events, needs }
     Gemini with JSON output. Prompt: extract events only, never totals.
     Validate every item_id against items; unknown -> needs.ask "item".
     If no key: 400 {error:"key not set"}.

## Data
booking: { id, name, createdAt, status:"open"|"closed",
           items:[{ id, hi, en, out }] }        // out = Gaya
event (append-only, never edited or deleted):
  { id, bookingId, seq, batch, ts, type:"add"|"correct"|"undo",
    itemId, qty, damaged, targetBatch, transcript, source:"voice"|"typed" }
One spoken sentence = one batch; a multi-item add = several add rows, same batch.
Totals per item, derived ONLY in tally.js:
- a batch is undone if a later undo targets it
- a correct targets the latest single-item add batch and replaces its qty
  (damaged stays unless the correction states it)
- Aaya = sum of active add qty (damaged items count as returned)
- Toota = sum of active damaged
- Baaki = Gaya − Aaya (if negative, show "+N ज़्यादा")
Parser and LLM never compute totals. Replies read numbers from tally.js only.
Seed on first run: booking "शर्मा जी की शादी" (Sharma ji ki shaadi):
kursi 100, table 10, plate 200, gadda 10, gilaas 50.

## Items and aliases
kursi:  kursi kursiyan kursiyon kursiya chair chairs कुर्सी कुर्सियाँ कुर्सियां
table:  table tables tebal mez mej टेबल मेज़ मेज
plate:  plate plates plet thali thaali थाली प्लेट
gadda:  gadda gadde gadda mattress mattresses गद्दा गद्दे
gilaas: gilaas gilas glass glasses गिलास
dari:   dari darri carpet दरी
Display names: कुर्सी टेबल प्लेट गद्दा गिलास दरी (Roman name small below).

## Numbers (numbers.js)
- Digits, English one…hundred, and a FULL Hindi 1–100 table in Roman (with
  common spelling variants: atthara/athara/atharah, pachaas/pachas, bees/bis)
  and Devanagari. sau=100, hazaar/hazar=1000 as multipliers ("do sau" = 200).
- Fractions: dedh 1.5, dhai/dhaai/dhai 2.5, aadha 0.5; saadhe X = X+0.5,
  sawa X = X+0.25, paune X = X−0.25. Apply to a following multiplier:
  "dhai darjan"=30, "dedh sau"=150, "aadha darjan"=6.
- darjan/dozen = 12 ("do darjan" = 24).
- Non-whole result ("dhai kursi") -> ask again.
- "do" counts as a number only when followed by an item word, a multiplier or
  darjan; otherwise it's the verb.

## Parser (parse.js) — pure function
Normalize: lowercase, strip punctuation except Devanagari, collapse spaces.
Intents, checked in order:
1. undo: "pichhla hatao", "pichli hatao", "hatao", "undo", "cancel"
2. correct: starts with nahi/nahin/galat/no AND has a number -> correct last
   add batch. If that batch had several items and no item is named ->
   needs {ask:"which-item"}.
3. status: "kya reh gaya", "kya baaki", "kitna baaki", "status", "kya bacha"
4. close: "booking band", "band karo", "khatam", "close"
5. if a question is pending: haan/ha/haa/yes/sahi -> yes; nahi/no -> no;
   a bare number answers "qty"; an item name answers "item".
6. add: split on aur/and/comma. Each part: number + item.
   Damage: "unmein se N tooti/toota/tute/broken/kharab", "N broken", "N tooti"
   attach N damaged to the item in the same or previous part.
   Ignore fillers: aur (meaning "more"), hai, hain, aaye, aayi, wapas, jodo, likho.
Returns { events, needs } with needs one of:
  {ask:"qty", itemId} | {ask:"item", word} | {ask:"confirm", events, reason} |
  {ask:"which-item"} | null
Nothing understood -> { events:[], unclear:true }. Then, if config.llm, call
/api/parse; else reply with the noise template.

## Guard checks before saving (code, not AI)
- Near-silent recording (peak RMS below threshold) -> noise reply, nothing saved.
- Item without number -> askQty; next utterance can be just a number.
- Unknown item -> askItem + one button per booking item.
- Aaya would exceed Gaya -> confirm with big हाँ / नहीं buttons (voice or tap).
- Multi-item result from the LLM path -> read back all, ask "सही है?" first.
  Rule-parser multi-item adds save directly.
- Damaged > qty -> ask again.
- No internet (nice-to-have): store audio as pending, show badge, process in
  order when online; reply offline template.

## Replies (replies.js) — Devanagari, spoken AND shown in big text
open:    "{booking} की बुकिंग। गिनती शुरू करो।"
add1:    "{qty} {item} जोड़े। {item} अब तक {aaya}।"
add1dmg: "{qty} {item} जोड़े, {d} टूटी। {item} अब तक {aaya}।"
addN:    "{qty1} {item1}, {qty2} {item2} जोड़े।"
correct: "बदल दिया। {qty} {item}। अब तक {aaya}।"
undo:    "पिछली एंट्री हटा दी। {item} अब तक {aaya}।"
status:  for each item with baaki>0 or toota>0, in booking order:
         "{item}: {gaya} में से {aaya} आई, {toota} टूटी, {baaki} बाकी।"
         (omit ", {toota} टूटी" when 0; omit "{baaki} बाकी" when 0),
         then "बाकी सब पूरा।" If nothing missing or broken: "सब पूरा आ गया।"
closeAsk: "अभी {n} चीज़ें बाकी हैं। फिर भी बंद करें?"  (n = total baaki)
closed:  "बुकिंग बंद। समरी भेज सकते हो।"
noise:   "आवाज़ साफ़ नहीं आई, दोबारा बोलिए।"
askQty:  "कितनी {item}?"
askItem: "{word} इस बुकिंग में नहीं है। कौन सी चीज़?"
over:    "{item} {gaya} ही गई थीं, {new} हो जाएँगी। सही है?"
confirm: "{list}। सही है?"
cancel:  "ठीक है, नहीं जोड़ा।"
offline: "नेट नहीं है, एंट्री सेव है, बाद में जुड़ेगी।"
Numbers in replies are digits.

## Voice
STT chain from /api/config: wispr|deepgram (record WAV, POST /api/stt) ->
browser webkitSpeechRecognition (lang "hi-IN", start on press, stop on
release) -> typed input (always visible, small, under the mic button).
If a server STT call fails, fall back to browser recognition for the next press
and show a small notice.
Recorder: pointerdown starts, pointerup/pointerleave/pointercancel stops.
Track RMS with an AnalyserNode. Convert to 16 kHz mono 16-bit WAV in the browser
(decode, OfflineAudioContext resample, encode). Disable context menu, long-press
selection and scrolling on the button.
TTS: speechSynthesis; prefer a voice whose lang starts with "hi"; rate ~0.95.
If none: show reply large and play a short WebAudio beep.
Status bar: "सुनना: Deepgram / Wispr / ब्राउज़र" and "AI: Gemini / key not set".
Mic needs HTTPS or localhost — mention in README.

## Screens and look
Dark theme by default (used at night): near-black background, high-contrast
text, marigold/saffron accent (#F2A623-ish), red for missing, green for complete.
Devanagari primary, small Roman underneath. Touch targets >= 56px; mic button
>= 112px round, bottom center, thumb reach. Big digits.
- Bookings: cards with open/closed badge, "नई बुकिंग" button, small link to /test.
- NewBooking: name + quantity per item (stepper or number input). Under 1 minute.
- PackUp: header with booking name and back button; grid rows per item:
  गया / आया / टूटा / बाकी. Changed row flashes. After a status check, baaki>0
  cells turn red. Last-entry card shows transcript and parsed result; corrected
  or undone entries shown struck through. Pending-question buttons appear above
  the mic. Reply text shown large. Status bar at top.
- Summary: per-item table, totals missing and damaged, "WhatsApp पर भेजो" button
  -> https://wa.me/?text=<encoded plain-text summary>. Summary text includes
  booking name, date, per-item lines, and "— Waapsi Ginti".
- TestPage (/test): runs testcases.js in memory (no mic, no keys) and shows
  pass/fail per case with expected vs actual.

## Test cases (testcases.js; booking: kursi 100, table 10, plate 200, gadda 10, gilaas 50)
Each case: optional seed events, then utterances in order, then expectations.
A. seed kursi +58.
   "bees kursiyan aur, unmein se ek tooti hai" -> kursi aaya 78, toota 1;
     reply "20 कुर्सी जोड़े, 1 टूटी। कुर्सी अब तक 78।"
   "nahi, pichhla atthara tha" -> kursi aaya 76, toota 1;
     reply "बदल दिया। 18 कुर्सी। अब तक 76।"
   "pichhla hatao" -> kursi aaya 58, toota 0
B. "das table aur pachaas plate" -> table 10, plate 50;
   reply "10 टेबल, 50 प्लेट जोड़े।"
C. "dhai darjan gilaas" -> gilaas 30
D. "20 chairs, one broken" -> kursi 20, toota 1
E. "बीस कुर्सी" -> kursi 20
F. "kursi" -> needs ask qty (kursi), reply "कितनी कुर्सी?", nothing saved;
   then "pandrah" -> kursi 15
G. "das shamiyana" -> needs ask item "shamiyana", nothing saved
H. seed kursi +95. "das kursi" -> needs confirm (over); then "nahi" -> kursi 95,
   reply "ठीक है, नहीं जोड़ा।"
I. seed kursi +98 (1 damaged), table +10, plate +200, gadda +8, gilaas +50.
   "kya reh gaya" -> reply exactly
   "कुर्सी: 100 में से 98 आई, 1 टूटी, 2 बाकी। गद्दा: 10 में से 8 आई, 2 बाकी। बाकी सब पूरा।"
J. same seed as I. "booking band karo" -> needs confirm, reply
   "अभी 4 चीज़ें बाकी हैं। फिर भी बंद करें?"; then "haan" -> booking closed,
   reply "बुकिंग बंद। समरी भेज सकते हो।"
K. "dedh sau plate" -> plate 150
L. "do darjan gilaas" -> gilaas 24
M. "haan bhai chalo" with nothing pending -> unclear, nothing saved
N. "dhai kursi" -> asks again, nothing saved

## Build phases (commit after each)
1. Skeleton: repo files, .gitignore, Docker, Express serving a Vite React page,
   /api/config. Verify docker compose up -> localhost:3000 shows the page.
2. Brain: numbers, items, parser, tally, replies, testcases, npm test passing.
3. Screens: bookings (seeded), pack-up grid, typed input, replies + TTS,
   correction/undo, status, close, summary + WhatsApp, /test page.
4. Voice: hold-to-talk, browser recognition, recorder + WAV, Deepgram via
   /api/stt, status bar, fallbacks.
5. Guards: questions with buttons (qty, item, over-return, close), noise check,
   Gemini fallback via /api/parse.
6. Polish: new-booking form, README, line count. (Nice-to-haves only if time:
   Wispr adapter, offline queue, sound-alike buttons, PWA manifest.)
7. README must include: what it is, one-command start, keys are optional and
   what each unlocks, how voice fallbacks work, /test page, Wispr status,
   architecture sketch, test commands.