import test from 'node:test';
import assert from 'node:assert/strict';
import { validate } from '../llm.js';
import { publicConfig } from '../config.js';

const items = [{ id: 'kursi' }, { id: 'plate' }];

test('validate keeps known items with whole counts only', () => {
  const out = validate({ events: [{ itemId: 'kursi', qty: 20, damaged: 1 }, { itemId: 'plate', qty: 1.5 }, { itemId: 'kursi', qty: -3 }] }, items);
  assert.deepEqual(out, { events: [{ itemId: 'kursi', qty: 20, damaged: 1 }], needs: null });
});

test('validate turns an unknown item id into an item question', () => {
  const out = validate({ events: [{ itemId: 'shamiyana', qty: 5 }] }, items);
  assert.deepEqual(out.needs, { ask: 'item', word: 'shamiyana', qty: 5 });
});

test('validate drops damaged counts larger than the count', () => {
  assert.equal(validate({ events: [{ itemId: 'kursi', qty: 2, damaged: 5 }] }, items).events[0].damaged, 0);
});

test('config never exposes keys and treats placeholders as unset', () => {
  assert.deepEqual(publicConfig({}), { stt: 'browser', llm: false });
  assert.deepEqual(publicConfig({ GEMINI_API_KEY: 'your-gemini-key-here', DEEPGRAM_API_KEY: 'your-deepgram-key-here' }), { stt: 'browser', llm: false });
  const cfg = publicConfig({ GEMINI_API_KEY: 'abc123', DEEPGRAM_API_KEY: 'def456' });
  assert.deepEqual(cfg, { stt: 'deepgram', llm: true });
  assert.ok(!JSON.stringify(cfg).includes('abc123'));
});
