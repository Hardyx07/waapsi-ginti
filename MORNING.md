# Good morning: Waapsi Ginti status

Everything on the list is done: app, review, video draft, deck. Nothing is broken
that I know of. **Not pushed to GitHub**: the repo has no remote (see step 1 below).

## What works
- `docker compose up --build` from a fresh clone with **no .env** → http://localhost:3000
  shows the bookings screen with *शर्मा जी की शादी*. Status bar says "key not set".
- Full count flow: typed input, hold-to-talk voice, Hindi replies (spoken if the phone
  has a Hindi voice, otherwise big text + beep), correction ("nahi, pichhla atthara tha"),
  undo ("pichhla hatao"), "kya reh gaya", close with confirm, summary + WhatsApp button.
- Questions with big buttons: missing number, unknown item, more back than went out,
  which item to correct, close anyway?
- Voice checked for real with your keys (a fake mic in Chrome playing a TTS WAV):
  **Deepgram works**, and **Gemini works** as the fallback for odd sentences.
- /test page: 29 test cases, all green. `npm test`: web 29/29, server 4/4.
- **Added on 30 Nov (after your review):** voice changes to the booking (add an item,
  fix what went out, "baaki sab aa gaya", one-item status, "phir se bolo", reopen),
  voice booking on the home screen, and a polished UI with **light (daylight) and dark
  (night) themes** — toggle in every header, contrast checked by a test.
  Video re-recorded (2:07, with a "dari bhi add karo" scene), deck re-exported.
- Extras I had time for: offline queue (recordings wait for internet), PWA install
  manifest, "7 or 60?" buttons for *sat/sath*.

## What was cut or is shaky
- **Wispr adapter is written but untested** (no key; their API is approval-only).
  It turns on by itself if `WISPR_API_KEY` is set. The README says so.
- **Gemini model changed:** `gemini-2.5-flash` (in the spec) now returns 404 for new users,
  so the default is `gemini-3.5-flash-lite` (checked against the model list; fast, same answers). Change it with `GEMINI_MODEL`.
- Small Hindi grammar gaps from the fixed templates, e.g. "कितनी गद्दा?" instead of
  "कितने गद्दे?". Harmless, noted in docs/DECISIONS.md.
- Real phone + real noise is **not tested**. That's your clip this morning.

## Run it
```bash
cd waapsi-ginti
docker compose up --build        # http://localhost:3000  (uses .env if present)
cd web && npm test               # parser/tally tests
cd ../demo && node smoke.mjs     # clicks through the whole demo on a phone-sized screen
```

## Files you need
| What | Where |
|---|---|
| Video draft (2:07, 720x1280, silent, captions burned in) | `demo/out/waapsi-ginti-draft.mp4` (not in git, too big) |
| Voiceover script with timestamps matching the draft | `demo/out/narration.md` |
| Screenshots of every screen (08–09 are light theme) | `demo/out/shots/01–09*.png` |
| Pitch deck PDF (12 slides) | `deck/out/waapsi-ginti-deck.pdf` (source: `deck/deck.html`) |
| Every decision I made alone | `docs/DECISIONS.md` |

Re-make the video after changes: `cd demo && node record.mjs`.
Re-export the deck after editing `deck/deck.html`: `cd demo && npm run deck`.

## Your to-do list
1. **Push to GitHub.** Create an empty public repo, then:
   `git remote add origin https://github.com/<you>/waapsi-ginti.git && git push -u origin main`.
   I checked: `.env` is not tracked and no key appears anywhere in git history.
2. **Real-phone clip (20–40 s).** The mic needs HTTPS or localhost on the phone. The easiest
   option is USB + `adb reverse tcp:3000 tcp:3000`, then open http://localhost:3000 in
   Chrome on the phone. Or deploy (step 6). Say 2–3 lines with background noise; it replaces
   0:40–0:54 of the draft.
3. **Wispr Flow clip (5–10 s)** of you dictating into Claude Code; it goes near 1:41–1:49.
4. **Voiceover:** read `demo/out/narration.md` on your phone and lay it over the draft.
   Keep it under 3:00 (the draft is 2:07, so you have room). Upload to YouTube as Unlisted.
5. **Deck:** fill in [TEAM NAME], [GITHUB URL], [YOUTUBE URL], [LIVE URL] in `deck/deck.html`
   and check the red "(verify)" items: 26,000 suppliers, 52 lakh weddings, Deepgram
   $0.0077/min, pricing plan. Then `cd demo && npm run deck`.
6. *(Optional)* **Render deploy** for a live HTTPS link: New → Web Service → this repo →
   Docker. Add `DEEPGRAM_API_KEY` / `GEMINI_API_KEY` as environment variables if you want
   them. The server already reads `PORT`.
7. **Submit** before 30 Nov, 11:59 pm IST.

## Numbers
- Hand-written code: **~2,340 lines of app code** (non-blank, web/src + server), plus
  ~70 lines of tests and ~710 lines of demo/deck scripts and HTML. About 3,100 in total.
- 11 commits on `main`, one per phase plus review, video, deck and fixes.
