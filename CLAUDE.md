# Waapsi Ginti — overnight build manual

You are building a hackathon submission alone, overnight, while the human sleeps.
Hackathon: "India Runs on Voice" by Scaler x Wispr Flow, Round 2. Track: Small business.
Submission deadline: 30 Nov 2026, 11:59 pm IST. The human submits in the morning.

## What to produce, in this order
1. CODE — the working app, per docs/SPEC.md (phases 1–7).
2. REVIEW — self-review + fresh-clone Docker test (section below).
3. VIDEO — draft demo video + narration script, per docs/VIDEO.md.
4. DECK — pitch deck PDF, per docs/DECK.md.
5. MORNING REPORT — write MORNING.md for the human (section below).

## Overnight rules
- Do not stop to ask questions. Nobody is awake. Make the most reasonable choice,
  write it in docs/DECISIONS.md (one line each), and continue.
- Keep docs/PROGRESS.md updated: phase checklist with [x] marks, and what's next.
  If your session ends or is interrupted, the next session resumes from it.
  At the start of every session, read PROGRESS.md first.
- Commit after every phase with a clear message. If `git push` works, push after
  every commit. If it fails, keep committing locally and note it in MORNING.md.
- NEVER commit .env or any API key. .env must be in .gitignore before the first
  commit. Never print key values in logs, code, docs or the video.
- The app must start with `docker compose up --build` and NO .env at every commit
  after phase 1. Don't break this.
- Timebox: if anything blocks you for more than ~30 minutes, cut it, log it in
  DECISIONS.md, and move on. A working core beats a broken full feature set.
- You may read the web for docs (Deepgram, Wispr Flow, Gemini, Playwright).

## Priority and cut list (cut from the bottom first)
Must ship:
  docker setup, bookings screen, pack-up grid, typed input, rule parser,
  append-only log, spoken replies, correction/undo, "kya reh gaya", close flow,
  summary + WhatsApp, test page, browser speech recognition, README
Should ship:
  Deepgram speech-to-text, Gemini fallback parser, missing-number / unknown-item /
  over-return questions with buttons, volume check, video draft, deck PDF
Nice to have (cut first):
  Wispr Flow adapter, offline pending queue, sound-alike buttons (saat/saath),
  PWA manifest/installable, new-booking form polish

## REVIEW (after code, before video)
1. `cd web && npm test` passes (all test cases in docs/SPEC.md).
2. Fresh-clone test, exactly like the judges:
   git clone <this repo or local path> into a temp folder, with NO .env,
   run `docker compose up --build`, then confirm http://localhost:3000 returns the
   app HTML (not an error, not a default page) and /api/config returns JSON.
   Stop the container afterwards.
3. Open the app in Playwright (mobile viewport 390x844), go through the demo flow
   with the typed input, and check the grid numbers and reply texts match SPEC.
4. Check /test shows all cases passing.
5. Count lines of code you wrote (excluding node_modules, lockfiles, dist):
   note the number in MORNING.md. Must be well above 300.
Fix anything that fails before moving on.

## MORNING.md (write last)
Short, plain English, for a tired human:
- What works, what was cut, anything broken.
- Exact commands to run the app locally.
- Whether GitHub push worked; repo status.
- Where the video draft, narration script, screenshots and deck PDF are.
- The human's remaining to-do list (record real-phone clip, voiceover, YouTube
  upload, verify deck numbers, optional Render deploy, submit).
- Line count of hand-written code.

## Phase 0 — Preflight (run first, while the human is awake)
Goal: nothing blocks the overnight run. Check, install, test, then report.
1. Print versions: node, npm, git, docker, docker compose. Confirm Docker is running
   (`docker info`).
2. Git: confirm a remote named origin exists. Make the first commit (.gitignore with
   .env, CLAUDE.md, docs/) and push it. If push fails, report exactly why.
3. Install tools in a demo/ package: playwright (+ `npx playwright install chromium`)
   and ffmpeg-static. Take a test screenshot of https://example.com to prove it works.
4. Keys: if .env exists, check which keys are present (never print values).
   Make one tiny test call to each: Gemini (a one-word prompt) and Deepgram
   (transcribe a short generated WAV, e.g. a tone or system TTS if available;
   an empty transcript is fine — we only check auth and endpoint). Report OK/failed.
5. Run one command of each kind you'll need overnight (npm install, npx,
   docker compose version, git status) so the human can grant "always allow".
6. Report a short checklist: what's ready, what failed, and exactly what the human
   must do before sleeping. Then STOP and wait for the human to say "go".