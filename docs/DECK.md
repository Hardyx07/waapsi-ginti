# Pitch deck (PDF)

Judges READ THE WORDS, not the pictures. Every key point must be real text.
Produce deck/deck.html (one 16:9 slide per section, 1280x720, clean, dark text on
light background, large readable type, marigold accent) and export
deck/out/waapsi-ginti-deck.pdf with Playwright page.pdf (landscape, one slide per
page, text must stay selectable — no slides rendered as images).
Use screenshots from demo/out/shots/ on slides 3 and 6 as small supporting images.
Keep [TEAM NAME], [GITHUB URL], [YOUTUBE URL], [LIVE URL] as visible placeholders.
Items marked (verify) stay in the PDF with "(verify)" so the human checks them.

## Slide 1 — Title
Waapsi Ginti: a voice tally for wedding tent-house crews
"Ginti bolo, chinta chhodo."
India Runs on Voice — Round 2 · Track: Small business · [TEAM NAME]

## Slide 2 — The problem
- After every wedding, tent-house crews load hundreds of rented chairs, tables,
  plates and mattresses back onto a tempo in batches.
- It's late, dark and loud. Everyone's hands are full. The count lives in the
  supervisor's head or on a rushed paper tally.
- Shortfalls show up only at the godown. Then it's another trip to the venue, a
  loss the owner absorbs, blame on a worker, or an argument with the host family.

## Slide 3 — The solution
- The supervisor holds one big button and speaks: "Bees kursiyan aur, unmein se
  ek tooti hai." The app adds 20 chairs, marks 1 broken, and says it back.
- Corrections by voice: "Nahi, pichhla atthara tha."
- Before the truck leaves: "Kya reh gaya?" -> "Kursi: 100 mein se 98 aayi,
  ek tooti, do baaki."
- At the end, the owner gets an item-by-item WhatsApp summary.

## Slide 4 — Why voice comes first
- Hands are carrying stacks of chairs; eyes are on the load, not a screen.
- Many supervisors don't read English comfortably; every entry is spoken back
  in Hindi, so nobody needs to read.
- Understands how crews actually count: Hindi number words (dhai, saadhe,
  darjan), Hinglish ("20 chairs, one broken"), regional accents.

## Slide 5 — Who it's for, and how many
- Primary users: tent-house supervisors and loading crews. Buyers: tent-house
  owners. Also benefits host families, who get a clear record instead of a dispute.
- One business directory lists about 26,000 tent-house suppliers in India; many
  small ones aren't online, so the real number is higher. (verify source)
- At 4–6 people per small unit, listed businesses alone mean roughly
  1–1.5 lakh workers.
- About 52 lakh weddings were expected between 21 Nov and 15 Dec 2026, many on
  lawns and in banquet halls served by tent houses. (verify source)
- Next: caterers, event-equipment and sound/light rentals — any business that
  sends items out and counts them back.

## Slide 6 — How it works (built for reliability)
- Hearing: speech-to-text turns the spoken sentence into words.
- Understanding: our own Hindi rule parser handles common sentences instantly,
  offline and free; an AI model is used only for unusual sentences.
- Deciding: code validates every entry and appends it to a log. Totals come only
  from the log — AI never calculates or stores a number.
- Speaking: fixed Hindi reply templates filled from the log, so the app never says
  a number the log doesn't hold.
- When unsure, it asks: "Kitni kursi?", unknown items show buttons, returns above
  what went out need a "haan".

## Slide 7 — What it depends on, and what if it gets costly or stops
- Speech-to-text: Deepgram Nova-3 (Hindi) today. Designed for Wispr Flow as the
  main engine; Wispr's API is approval-only, access requested, adapter ready behind
  one setting. Fallback: the phone browser's built-in speech recognition (free).
  Last resort: typing.
- Understanding: our rule parser (no cost, no dependency). Fallback for unusual
  sentences: Google Gemini. If Gemini stops, the app asks the user to rephrase.
- Voice replies: the phone's built-in Hindi voice (free, works offline).
- Cost estimate: about 40 entries x 3 seconds = 2 minutes of audio per booking;
  at Deepgram's listed rate of about $0.0077/min that's roughly ₹1–2 per
  booking. (verify current pricing)
- If any provider gets expensive or shuts down: each layer switches by one
  setting, and the core count works with no paid service at all.

## Slide 8 — Launch plan
- First 10 users: visit tent-house godowns in our city in person during the
  wedding season; set up their first booking with them (under a minute).
- Free for the pilot season. Later: a small monthly fee per owner. (team to confirm)
- Built-in spread: every WhatsApp summary carries the Waapsi Ginti name and is
  seen by owners and host families.
- Grow through tent-house supplier associations and the local supplier markets
  where owners buy and rent stock; then extend to caterers and equipment rentals.

## Slide 9 — How we'll know it works
Pilot: 10 tent houses, one wedding season, compared with how they managed before.
- Return trips for missing items: down by half.
- Bookings where a shortfall is first found at the godown: under 10%.
- Voice entries saved without correction: at least 90%, in real venue noise.
- Still used for 8 of 10 bookings after a month, without reminders —
  the signal that matters most.

## Slide 10 — Risks, honestly
- Speed under pressure: if it mishears or adds seconds per batch, supervisors
  drop it after one bad night. Answer: push-to-talk, read-back, tap-to-confirm,
  testing at a real loud venue before adding features.
- It only helps if the outgoing list is entered: booking setup must take under a
  minute.

## Slide 11 — What's built now, and what's next
Built in this prototype: voice logging in Hindi/Hinglish, corrections, "kya reh
gaya", clarifying questions, WhatsApp summary, test page, runs without API keys,
one-command Docker start.
For the finale: Wispr Flow as the main speech engine, several crew phones counting
into one booking, offline queue for weak venue internet, owner dashboard, more
Indian languages.

## Slide 12 — Links
GitHub: [GITHUB URL] · Demo video: [YOUTUBE URL] · Live: [LIVE URL]
Built by voice with Wispr Flow.