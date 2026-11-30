import test from 'node:test';
import assert from 'node:assert/strict';
import { CASES, TEST_BOOKING } from '../src/testcases.js';
import { stepFromLlm } from '../src/engine.js';
import { runCase } from '../src/testrunner.js';
import { tokenize } from '../src/parser/normalize.js';
import { readNumber } from '../src/parser/numbers.js';

for (const testCase of CASES) {
  test(`case ${testCase.id}: ${testCase.title}`, () => {
    const failed = runCase(testCase).checks.filter((c) => !c.pass);
    assert.deepEqual(failed, []);
  });
}

const value = (text) => readNumber(tokenize(text), 0)?.value;

test('number phrases', () => {
  const expected = {
    'dedh sau': 150, 'dhai darjan': 30, 'aadha darjan': 6, 'do darjan': 24, 'do sau': 200,
    'saadhe teen sau': 350, 'sawa sau': 125, 'paune do sau': 175, 'ek sau das': 110,
    'do sau pachaas': 250, hazaar: 1000, 'twenty five': 25, 'one hundred and five': 105,
    atharah: 18, bis: 20, pachas: 50, 'साढ़े तीन सौ': 350, '१२': 12, 'डेढ़ सौ': 150,
  };
  for (const [text, n] of Object.entries(expected)) assert.equal(value(text), n, text);
});

test('every Hindi number from 1 to 100 is known in Devanagari', () => {
  const words = 'एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे'.split(' ');
  assert.equal(words.length, 99);
  words.forEach((w, i) => assert.equal(value(w), i + 1, w));
  assert.equal(value('सौ'), 100);
});


test('AI result with several items is read back and needs a yes', () => {
  const state = { booking: TEST_BOOKING, events: [], pending: null };
  const res = stepFromLlm(state, 'kuch bhi', { events: [{ itemId: 'kursi', qty: 20 }, { itemId: 'plate', qty: 12 }] });
  assert.equal(res.events.length, 0);
  assert.equal(res.pending.ask, 'confirm');
  assert.equal(res.reply, '20 कुर्सी, 12 प्लेट। सही है?');
});

test('AI result: unknown ids, fractions and zero are dropped; one item saves directly', () => {
  const state = { booking: TEST_BOOKING, events: [], pending: null };
  const res = stepFromLlm(state, 'x', { events: [{ itemId: 'tent', qty: 3 }, { itemId: 'kursi', qty: 2.5 }, { itemId: 'table', qty: 4 }, { itemId: 'plate', qty: 0 }] });
  assert.deepEqual(res.events.map((e) => [e.itemId, e.qty]), [['table', 4]]);
});

test('AI result with nothing usable gives the noise reply', () => {
  const res = stepFromLlm({ booking: TEST_BOOKING, events: [], pending: null }, 'x', { events: [] });
  assert.equal(res.unclear, true);
  assert.equal(res.reply, 'आवाज़ साफ़ नहीं आई, दोबारा बोलिए।');
});

import { parseNewBooking, stepNewBooking } from '../src/bookingVoice.js';

test('voice booking: name and items in one sentence', () => {
  const p = parseNewBooking('Verma ji ki shaadi, sau kursi, das table, pachaas plate');
  assert.equal(p.name, 'Verma ji ki shaadi');
  assert.deepEqual(p.items.map((i) => [i.id, i.out]), [['kursi', 100], ['table', 10], ['plate', 50]]);
  const d = parseNewBooking('वर्मा जी की शादी सौ कुर्सी दस टेबल');
  assert.equal(d.name, 'वर्मा जी की शादी');
  assert.deepEqual(d.items.map((i) => [i.id, i.out]), [['kursi', 100], ['table', 10]]);
});

test('voice booking: "nayi booking" prefix and custom items', () => {
  const p = parseNewBooking('nayi booking Mehta reception 50 kursi 5 tambu 2 generator');
  assert.equal(p.name, 'Mehta reception');
  assert.deepEqual(p.items.map((i) => [i.id, i.out, i.custom]), [['kursi', 50, false], ['c-tambu', 5, true], ['generator', 2, false]]);
});

test('voice booking: asks for the name, merges more items, creates only after haan', () => {
  let s = {};
  const say = (t) => { const r = stepNewBooking(s, t); s = { pending: r.pending, draft: r.draft }; return r; };
  assert.equal(say('sau kursi das table').reply, 'बुकिंग का नाम क्या है?');
  assert.equal(say('Verma ji ki shaadi').reply, 'Verma ji ki shaadi: 100 कुर्सी, 10 टेबल। बना दूँ?');
  const more = say('aur 20 gadde');
  assert.equal(more.create, null);
  assert.equal(more.reply, 'Verma ji ki shaadi: 100 कुर्सी, 10 टेबल, 20 गद्दा। बना दूँ?');
  const done = say('haan');
  assert.deepEqual(done.create.items.map((i) => [i.id, i.out]), [['kursi', 100], ['table', 10], ['gadda', 20]]);
});

test('voice booking: nahi cancels, chatter asks again', () => {
  let r = stepNewBooking({}, 'Sharma ji, 50 kursi');
  r = stepNewBooking({ pending: r.pending, draft: r.draft }, 'nahi');
  assert.equal(r.reply, 'ठीक है, नहीं बनाई।');
  assert.equal(stepNewBooking({}, 'haan bhai chalo').unclear, true);
});
