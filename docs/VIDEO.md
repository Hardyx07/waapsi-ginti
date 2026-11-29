# Demo video plan (max 3:00)

Judges watch on YouTube (public or unlisted). Goal: show the product working.
You (the agent) produce a DRAFT; the human adds a real-phone clip and voiceover
in the morning and uploads it.

## What you produce (in demo/out/)
1. waapsi-ginti-draft.mp4 — under 3:00, 1080x1920 or 720x1280 portrait, burned-in
   captions, no audio needed (browser TTS isn't captured).
2. narration.md — the voiceover script below with final timestamps matching
   the draft.
3. shots/*.png — clean screenshots of every screen (bookings, pack-up mid-count,
   status with red cells, a question with buttons, summary, /test all green)
   for the deck.

## How to make it
- If a video-generation skill is available to you, you may use it. Otherwise:
- Use Playwright (Chromium) against the running app (docker compose up),
  viewport 390x844, deviceScaleFactor 2, recordVideo on.
- Drive the demo with the typed input box (type sentence, press Enter), pausing
  ~2.5–3.5 s after each step so the grid flash and reply are readable.
- Captions: inject a fixed caption bar into the page via page.evaluate
  (large white text on dark band, top of screen) showing what the supervisor
  "says" in Roman Hindi + English meaning. Do NOT edit app code for this.
- Title/problem/closing cards: simple HTML pages in demo/cards/, recorded the
  same way (3–6 s each).
- Join clips and convert to MP4 with ffmpeg (use the ffmpeg-static npm package if
  ffmpeg isn't installed). Clear browser storage before recording so the seed
  booking is fresh.
- Keep scripts in demo/ (record.mjs, cards/, README section explaining how to
  re-run). Add demo/out to .gitignore except narration.md and shots/.

## Storyboard and narration (English voiceover, Hindi on screen)
0:00–0:15  CARD: "Every wedding night, a tent-house crew counts hundreds of chairs,
           plates and mattresses back onto a tempo — in the dark, in the noise,
           from memory."
           VO: "After every wedding, tent-house crews load hundreds of rented items
           back onto the truck, late at night. The count lives in someone's head.
           Missing chairs show up only at the godown — and that means another
           trip, a loss, or an argument."
0:15–0:25  CARD: "Waapsi Ginti — hold, speak, done."
           VO: "Waapsi Ginti is a voice tally. The supervisor holds one button
           and speaks, in Hindi, while his hands are busy."
0:25–0:40  Bookings -> open "शर्मा जी की शादी". Caption: reply "गिनती शुरू करो".
           VO: "He opens tonight's booking. Everything that went out is listed."
0:40–1:00  "bees kursiyan aur, unmein se ek tooti hai" -> row flashes.
           VO: "Twenty chairs, one broken. The app logs it and says it back,
           so he never needs to read the screen."
1:00–1:15  "das table aur pachaas plate"  VO: "Several items in one sentence."
1:15–1:30  "dhai darjan gilaas" -> 30.  VO: "It understands how people actually
           count — dhai darjan is thirty glasses."
1:30–1:45  "nahi, pichhla atthara tha" -> struck through, replaced.
           VO: "Misheard or miscounted? Just say nahi, and correct it."
1:45–2:05  "kursi" -> "कितनी कुर्सी?" -> "pandrah". Then "das shamiyana" ->
           item buttons. VO: "If something's missing or unclear, it asks
           instead of guessing."
2:05–2:25  "kya reh gaya?" -> red cells + reply.
           VO: "Before the truck leaves, he asks what's left. Two chairs and two
           mattresses are still at the venue — while there's still time to look."
2:25–2:40  "booking band karo" -> confirm -> summary -> WhatsApp button.
           VO: "He closes the booking and the owner gets the summary on WhatsApp."
2:40–2:50  /test page all green + status bar "key not set".
           VO: "Totals are calculated by code, never by AI, and the app runs
           even with no API keys."
2:50–3:00  CARD: "Waapsi Ginti — ginti bolo, chinta chhodo. Built by voice with
           Wispr Flow." VO: "Built for India's tent-house crews. Built by voice."

## Human's morning additions (list these in MORNING.md)
- Record 20–40 s on a real Android phone (screen recording with mic) speaking
  2–3 lines for real, ideally with background noise. Replace 0:40–1:15 with it.
- Record 5–10 s of dictating a prompt into Claude Code with Wispr Flow
  (screen capture) — can sit at 2:40–2:50.
- Record the voiceover from narration.md on a phone; lay it over the draft.
- Export under 3:00, upload to YouTube as Unlisted, copy the link.