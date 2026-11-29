# Decisions

- Phase 0 preflight was not run before the overnight start; its checks happen as each tool is first needed.
- No git remote and no `gh` CLI: commits stay local, nothing is pushed or published on the human's behalf.
- Vite 7 + plugin-react 5 because the machine and the image run Node 20.
- No router library: four screens and /test are handled with the History API.
- Keys still equal to the .env.example placeholders ("your-...") count as not set.
- Added web/src/engine.js: one pure step() that runs parser + guards + replies; the app, npm test and /test all call it, so they can't drift apart.
- Hindi speech engines return Devanagari, so command words (nahi, hatao, kya reh gaya, band karo, haan, tooti, unmein) are mapped from Devanagari too (parser/lexicon.js); extra test cases O-U cover this.
- Text is folded (NFD, nukta removed, chandrabindu -> anusvara, Devanagari digits -> ASCII) so spelling differences between engines don't matter.
- "do" also counts as 2 before a damage word ("do tooti"), before "tha", after "se", and as a bare answer to "kitni?".
- "tooti" without a number is not guessed: the app asks again.
- "unmein se ek tooti" said on its own adds 1 broken to the previous entry (a correct event on damaged).
- A sentence with one problem (unknown item / missing number) holds the good parts and saves the whole sentence as one batch once answered; two problems -> ask again.
- Undo targets the latest active add batch (its corrections go with it); "cancel" while a question is open only drops the question.
- A correction names an item -> it fixes the latest batch holding that item. Corrections that push Aaya over Gaya also need a "haan".
- Status reply drops "बाकी सब पूरा।" when every item is already listed (nothing else to call complete).
- "and" is not mapped to "aur" so "one hundred and fifty" reads as 150.
