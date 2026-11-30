// Gemini-first: the action Gemini returns goes through the same guards.
// No network here; the actions are written by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TEST_BOOKING } from '../src/testcases.js';
import { stepFromAgent } from '../src/engine.js';
import { agentContext } from '../src/agentContext.js';

const seed = [{ bookingId: 'test', seq: 1, batch: 'b1', ts: 0, type: 'add', itemId: 'kursi', qty: 50, damaged: 0, targetBatch: null }];
const state = { booking: TEST_BOOKING, events: seed, pending: null, lastReply: '' };
const run = (say, ai) => stepFromAgent(state, say, { confidence: 'high', items: [], options: [], ...ai });

test('agent add saves straight away when sure and the rules agree', () => {
  const r = run('bees kursi', { action: 'add', items: [{ itemId: 'kursi', qty: 20 }] });
  assert.equal(r.events.length, 1);
  assert.equal(r.events[0].qty, 20);
});

test('agent add the rules cannot read is saved (misheard item)', () => {
  const r = run('cursive dus aur', { action: 'add', items: [{ itemId: 'kursi', qty: 10 }] });
  assert.equal(r.events[0]?.itemId, 'kursi');
});

test('agent and rules disagree -> read back and ask', () => {
  const r = run('bees kursi', { action: 'add', items: [{ itemId: 'kursi', qty: 12 }] });
  assert.equal(r.events.length, 0);
  assert.equal(r.pending?.ask, 'confirm');
});

test('low confidence -> read back and ask', () => {
  const r = run('kursee bis', { action: 'add', confidence: 'low', items: [{ itemId: 'kursi', qty: 20 }] });
  assert.equal(r.events.length, 0);
  assert.equal(r.pending?.ask, 'confirm');
});

test('broken count dropped by Gemini is taken from the rules', () => {
  const r = run('saat gilaas, ek toota hua hai', { action: 'add', items: [{ itemId: 'gilaas', qty: 7 }] });
  assert.equal(r.events[0]?.damaged, 1);
});

test('noise saves nothing', () => {
  const r = run('chai le aao', { action: 'noise' });
  assert.equal(r.events.length, 0);
  assert.ok(r.unclear);
});

test('pick asks with two options', () => {
  const r = run('tees gadde', { action: 'pick', items: [{ itemId: 'gadda' }], options: [3, 30] });
  assert.equal(r.events.length, 0);
  assert.deepEqual(r.pending?.options, [3, 30]);
});

test('all_back with a number is an add of that number (rules read 4, so it asks)', () => {
  const r = run('table sab aa gaye bas chaar baaki', { action: 'all_back', items: [{ itemId: 'table', qty: 6 }] });
  assert.equal(r.events.length, 0);
  assert.deepEqual([r.pending?.events[0]?.itemId, r.pending?.events[0]?.qty], ['table', 6]);
});

test('unknown item in an add becomes a question, not a save', () => {
  const r = run('das sofa', { action: 'add', items: [{ itemId: 'sofa', word: 'sofa', qty: 10 }] });
  assert.equal(r.events.length, 0);
  assert.equal(r.pending?.ask, 'item');
});

test('set_out still needs a haan', () => {
  const r = run('kursi 120 gayi thi', { action: 'set_out', items: [{ itemId: 'kursi', qty: 120 }] });
  assert.equal(r.events.length, 0);
  assert.equal(r.pending?.op, 'out');
});

test('context carries numbers and the open question', () => {
  const ctx = agentContext({ ...state, pending: { ask: 'qty', itemId: 'kursi' }, lastReply: 'कितनी कुर्सी?' });
  const kursi = ctx.items.find((i) => i.id === 'kursi');
  assert.deepEqual([kursi.gaya, kursi.aaya, kursi.baaki], [100, 50, 50]);
  assert.equal(ctx.pending.question, 'कितनी कुर्सी?');
});
