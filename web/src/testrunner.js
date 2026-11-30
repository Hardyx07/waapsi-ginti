// Runs the shared cases in memory: no mic, no keys, no storage.
import { step } from './engine.js';
import { totals } from './tally.js';
import { CASES, TEST_BOOKING } from './testcases.js';

const seedEvents = (seed = []) => seed.map((row, i) => ({
  bookingId: 'test', seq: i + 1, batch: `s${i + 1}`, type: 'add', ...row,
}));

const show = (v) => (typeof v === 'string' ? v : JSON.stringify(v));

export function runCase(testCase) {
  const booking = { ...TEST_BOOKING };
  let events = seedEvents(testCase.seed);
  let pending = null;
  let lastReply = '';
  const checks = [];

  for (const expect of testCase.steps) {
    const res = step({ booking, events, pending, lastReply }, expect.say);
    events = [...events, ...res.events];
    pending = res.pending;
    if (res.close) booking.status = 'closed';
    if (res.reopen) booking.status = 'open';
    lastReply = res.reply;
    const sums = totals(booking, events);
    const check = (label, expected, actual) => checks.push({
      say: expect.say, label, expected: show(expected), actual: show(actual), pass: show(expected) === show(actual),
    });

    for (const field of ['aaya', 'toota', 'gaya']) {
      for (const [id, n] of Object.entries(expect[field] || {})) check(`${id} ${field}`, n, sums[id]?.[field] ?? null);
    }
    if ('reply' in expect) check('reply', expect.reply, res.reply);
    if ('saved' in expect) check('rows saved', expect.saved, res.events.length);
    if ('closed' in expect) check('closed', expect.closed, booking.status === 'closed');
    if ('unclear' in expect) check('unclear', expect.unclear, res.unclear);
    if (expect.needs === null) check('no question', null, res.pending);
    for (const [k, v] of Object.entries(expect.needs || {})) check(`needs.${k}`, v, res.pending?.[k] ?? null);
  }
  return { id: testCase.id, title: testCase.title, checks, pass: checks.every((c) => c.pass) };
}

export const runAll = () => CASES.map(runCase);
