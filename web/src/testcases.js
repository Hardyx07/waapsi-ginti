// Shared test cases: run by `npm test` and by the /test page.
// A-N come from docs/SPEC.md; O onwards cover Devanagari speech-engine output
// and edge cases.

export const TEST_BOOKING = {
  id: 'test', name: 'शर्मा जी की शादी', status: 'open',
  items: [['kursi', 100], ['table', 10], ['plate', 200], ['gadda', 10], ['gilaas', 50]]
    .map(([id, out]) => ({ id, out })),
};

const add = (itemId, qty, damaged = 0) => ({ itemId, qty, damaged });
const NEARLY_DONE = [add('kursi', 98, 1), add('table', 10), add('plate', 200), add('gadda', 8), add('gilaas', 50)];
const STATUS_REPLY = 'कुर्सी: 100 में से 98 आई, 1 टूटी, 2 बाकी। गद्दा: 10 में से 8 आई, 2 बाकी। बाकी सब पूरा।';

// Step keys: say (the sentence), aaya / toota ({ itemId: n }), reply, needs
// (fields the open question must have; null = no question), saved (new log
// rows), closed, unclear.
export const CASES = [
  { id: 'A', title: 'Add with damage, correct, undo', seed: [add('kursi', 58)], steps: [
    { say: 'bees kursiyan aur, unmein se ek tooti hai', aaya: { kursi: 78 }, toota: { kursi: 1 }, reply: '20 कुर्सी जोड़े, 1 टूटी। कुर्सी अब तक 78।' },
    { say: 'nahi, pichhla atthara tha', aaya: { kursi: 76 }, toota: { kursi: 1 }, reply: 'बदल दिया। 18 कुर्सी। अब तक 76।' },
    { say: 'pichhla hatao', aaya: { kursi: 58 }, toota: { kursi: 0 } },
  ] },
  { id: 'B', title: 'Two items in one sentence', steps: [
    { say: 'das table aur pachaas plate', aaya: { table: 10, plate: 50 }, reply: '10 टेबल, 50 प्लेट जोड़े।' },
  ] },
  { id: 'C', title: 'dhai darjan = 30', steps: [{ say: 'dhai darjan gilaas', aaya: { gilaas: 30 } }] },
  { id: 'D', title: 'English with damage', steps: [{ say: '20 chairs, one broken', aaya: { kursi: 20 }, toota: { kursi: 1 } }] },
  { id: 'E', title: 'Devanagari input', steps: [{ say: 'बीस कुर्सी', aaya: { kursi: 20 } }] },
  { id: 'F', title: 'Missing number is asked', steps: [
    { say: 'kursi', needs: { ask: 'qty', itemId: 'kursi' }, reply: 'कितनी कुर्सी?', saved: 0 },
    { say: 'pandrah', aaya: { kursi: 15 } },
  ] },
  { id: 'G', title: 'Unknown item is asked', steps: [{ say: 'das shamiyana', needs: { ask: 'item', word: 'shamiyana' }, saved: 0 }] },
  { id: 'H', title: 'More than went out needs a yes', seed: [add('kursi', 95)], steps: [
    { say: 'das kursi', needs: { ask: 'confirm', reason: 'over' }, saved: 0 },
    { say: 'nahi', aaya: { kursi: 95 }, reply: 'ठीक है, नहीं जोड़ा।', saved: 0 },
  ] },
  { id: 'I', title: 'Kya reh gaya', seed: NEARLY_DONE, steps: [{ say: 'kya reh gaya', reply: STATUS_REPLY }] },
  { id: 'J', title: 'Close with items missing', seed: NEARLY_DONE, steps: [
    { say: 'booking band karo', needs: { ask: 'confirm' }, reply: 'अभी 4 चीज़ें बाकी हैं। फिर भी बंद करें?', closed: false },
    { say: 'haan', closed: true, reply: 'बुकिंग बंद। समरी भेज सकते हो।' },
  ] },
  { id: 'X', title: 'Saying no to closing keeps the booking open', seed: NEARLY_DONE, steps: [
    { say: 'booking band karo', needs: { ask: 'confirm' } },
    { say: 'nahi', closed: false, reply: 'ठीक है, बुकिंग चालू है।', needs: null },
  ] },
  { id: 'K', title: 'dedh sau = 150', steps: [{ say: 'dedh sau plate', aaya: { plate: 150 } }] },
  { id: 'L', title: 'do darjan = 24', steps: [{ say: 'do darjan gilaas', aaya: { gilaas: 24 } }] },
  { id: 'M', title: 'Chatter is not saved', steps: [{ say: 'haan bhai chalo', unclear: true, saved: 0 }] },
  { id: 'N', title: 'Half a chair asks again', steps: [{ say: 'dhai kursi', needs: { ask: 'qty' }, saved: 0 }] },
  { id: 'O', title: 'Hindi engine output: add, correct, undo', seed: [add('kursi', 58)], steps: [
    { say: 'बीस कुर्सियाँ और, उनमें से एक टूटी है।', aaya: { kursi: 78 }, toota: { kursi: 1 } },
    { say: 'नहीं, पिछला अठारह था', aaya: { kursi: 76 } },
    { say: 'पिछला हटाओ', aaya: { kursi: 58 } },
  ] },
  { id: 'P', title: 'Hindi engine output: status and close', seed: NEARLY_DONE, steps: [
    { say: 'क्या रह गया?', reply: STATUS_REPLY },
    { say: 'बुकिंग बंद करो', needs: { ask: 'confirm' } },
    { say: 'हाँ', closed: true },
  ] },
  { id: 'Q', title: 'Digits and Devanagari multipliers', steps: [
    { say: 'ढाई दर्जन गिलास', aaya: { gilaas: 30 } },
    { say: '२० कुर्सी और दो टेबल', aaya: { kursi: 20, table: 2 } },
    { say: 'do sau plate', needs: null, aaya: { plate: 200 } },
  ] },
  { id: 'R', title: '"jod do" is a verb, not 2', steps: [{ say: 'jod do', unclear: true, saved: 0 }] },
  { id: 'S', title: 'Correction asks which item', steps: [
    { say: 'das table aur pachaas plate', aaya: { table: 10, plate: 50 } },
    { say: 'nahi, chalis tha', needs: { ask: 'which-item' }, saved: 0 },
    { say: 'plate', aaya: { table: 10, plate: 40 } },
  ] },
  { id: 'T', title: 'More broken than counted asks again', steps: [{ say: 'do kursi, teen tooti', saved: 0 }] },
  { id: 'U', title: 'Unknown item, then picked', steps: [
    { say: 'das shamiyana', needs: { ask: 'item' } },
    { say: 'kursi', aaya: { kursi: 10 } },
  ] },
  { id: 'W', title: 'Sound-alike number: saat or saath?', steps: [
    { say: 'sath kursi', needs: { ask: 'pick', options: [60, 7] }, reply: '60 या 7 कुर्सी?', saved: 0 },
    { say: '60', aaya: { kursi: 60 } },
    { say: 'saat kursi', needs: null, aaya: { kursi: 67 } },
  ] },
  // ---- changes to the booking itself (voice, always confirmed) ----
  { id: 'Y1', title: 'Add an item to the booking, then undo it', steps: [
    { say: 'dari bhi add karo, 20 gayi thi', needs: { ask: 'confirm', op: 'item' }, reply: 'दरी, 20 गई थीं। बुकिंग में जोड़ूँ?', saved: 0 },
    { say: 'haan', gaya: { dari: 20 }, reply: 'दरी जोड़ दी। 20 गई थीं।' },
    { say: 'paanch dari', aaya: { dari: 5 } },
    { say: 'pichhla hatao', aaya: { dari: 0 }, gaya: { dari: 20 } },
    { say: 'pichhla hatao', gaya: { dari: null }, reply: 'दरी बुकिंग से हटा दी।' },
  ] },
  { id: 'Y2', title: 'Custom item, number asked separately', steps: [
    { say: 'tambu bhi add karo', needs: { ask: 'qty', op: 'item' }, reply: 'tambu कितनी गई थीं?' },
    { say: 'teen', needs: { ask: 'confirm', op: 'item' } },
    { say: 'haan', gaya: { 'c-tambu': 3 } },
    { say: 'do tambu', aaya: { 'c-tambu': 2 } },
  ] },
  { id: 'Y3', title: 'Item already in the booking', steps: [
    { say: 'kursi bhi add karo, 20 gayi thi', reply: 'कुर्सी पहले से बुकिंग में है।', saved: 0 },
  ] },
  { id: 'Y4', title: 'Unknown item asked, then added by voice', steps: [
    { say: 'das shamiyana', needs: { ask: 'item', word: 'shamiyana' } },
    { say: 'shamiyana bhi add karo, 12 gaye the', needs: { ask: 'confirm', op: 'item' } },
    { say: 'haan', gaya: { shamiyana: 12 } },
  ] },
  { id: 'Z1', title: 'Fix what went out', seed: [add('kursi', 90)], steps: [
    { say: 'kursi 120 gayi thi', needs: { ask: 'confirm', op: 'out' }, reply: 'कुर्सी 100 की जगह 120 गई थीं? सही है?', saved: 0 },
    { say: 'haan', gaya: { kursi: 120 }, reply: 'बदल दिया। कुर्सी 120 गई थीं, 30 बाकी।' },
    { say: 'pichhla hatao', gaya: { kursi: 100 }, aaya: { kursi: 90 } },
  ] },
  { id: 'Z2', title: 'Fix went-out below what came back warns', seed: [add('table', 8)], steps: [
    { say: 'table 5 gaye the', reply: 'टेबल 10 की जगह 5 गई थीं? पर 8 पहले ही आ चुकी हैं। सही है?' },
    { say: 'nahi', gaya: { table: 10 }, reply: 'ठीक है, नहीं बदला।' },
  ] },
  { id: 'Z3', title: '"20 kursi aa gayi" is still a return, not a went-out fix', steps: [
    { say: 'bees kursi aa gayi thi', aaya: { kursi: 20 }, gaya: { kursi: 100 } },
  ] },
  { id: 'AB1', title: 'Baaki sab aa gaya', seed: NEARLY_DONE, steps: [
    { say: 'baaki sab aa gaya', needs: { ask: 'confirm' }, reply: '2 कुर्सी, 2 गद्दा — सब आ गया? जोड़ूँ?', saved: 0 },
    { say: 'haan', aaya: { kursi: 100, gadda: 10 } },
    { say: 'kya reh gaya', reply: 'कुर्सी: 100 में से 100 आई, 1 टूटी। बाकी सब पूरा।' },
  ] },
  { id: 'AB2', title: 'Baaki sab kursi aa gayi (one item)', seed: NEARLY_DONE, steps: [
    { say: 'baaki sab kursi aa gayi', reply: '2 कुर्सी — सब आ गया? जोड़ूँ?' },
    { say: 'हाँ', aaya: { kursi: 100, gadda: 8 } },
  ] },
  { id: 'Q1', title: 'Ask about one item', seed: NEARLY_DONE, steps: [
    { say: 'kursi kitni baaki?', reply: 'कुर्सी: 100 में से 98 आई, 1 टूटी, 2 बाकी।' },
    { say: 'गद्दे कितने बाकी', reply: 'गद्दा: 10 में से 8 आई, 2 बाकी।' },
  ] },
  { id: 'R1', title: 'Phir se bolo repeats the last reply', steps: [
    { say: 'das table', reply: '10 टेबल जोड़े। टेबल अब तक 10।' },
    { say: 'phir se bolo', reply: '10 टेबल जोड़े। टेबल अब तक 10।', saved: 0 },
  ] },
  { id: 'R2', title: 'Close, then reopen', seed: NEARLY_DONE, steps: [
    { say: 'booking band karo' },
    { say: 'haan', closed: true },
    { say: 'das kursi', reply: 'यह बुकिंग बंद है।', saved: 0 },
    { say: 'booking kholo', needs: { ask: 'confirm', op: 'reopen' } },
    { say: 'haan', closed: false, reply: 'बुकिंग फिर खुल गई। गिनती चालू।' },
    { say: 'do kursi', aaya: { kursi: 100 } },
  ] },
  { id: 'R3', title: 'New booking inside a booking goes to the home screen', steps: [
    { say: 'nayi booking verma ji', reply: 'नई बुकिंग होम स्क्रीन से बनाओ। पीछे जाकर माइक दबाओ।', saved: 0 },
  ] },
  { id: 'V', title: 'English words written in Devanagari (Deepgram hi)', steps: [
    { say: 'twenty चेयर्स एंड ten टेबल्स', aaya: { kursi: 20, table: 10 } },
    { say: 'वन ब्रोकन', needs: { ask: 'which-item' }, saved: 0 },
    { say: 'टेबल', toota: { kursi: 0, table: 1 }, aaya: { table: 10 } },
  ] },
];
