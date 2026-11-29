// One utterance in, decisions out. Pure: no storage, no network, no UI.
// The app, `npm test` and the /test page all go through step(), so the guard
// checks (code, not AI) live here.
//
// step(state, transcript, source) -> { events, pending, reply, intent, close, unclear }
//   state  = { booking, events, pending }
//   events = new log rows to append (the log is never edited)
import { parse } from './parser/parse.js';
import { lastBatch, summaryCounts, totals } from './tally.js';
import { replies } from './replies.js';

const out = (reply, extra = {}) => ({
  events: [], pending: null, reply, intent: 'none', close: false, unclear: false, ...extra,
});

// Stamps new rows as one batch at the end of the log.
function stamp(state, rows, transcript, source) {
  let seq = state.events.reduce((max, e) => Math.max(max, e.seq), 0);
  const batch = `b${seq + 1}`;
  return rows.map((row) => ({
    bookingId: state.booking.id, seq: ++seq, batch, ts: Date.now(),
    itemId: null, qty: null, damaged: null, targetBatch: null, ...row, transcript, source,
  }));
}

// Guard: more back than went out needs a "haan". reason 'llm' always asks.
function saveAdd(state, rows, { transcript, source, confirmed = false, reason = null }) {
  if (rows.some((r) => r.damaged > r.qty)) return out(replies.tooManyBroken(), { intent: 'add' });
  if (!confirmed) {
    const before = totals(state.booking, state.events);
    const coming = {};
    for (const r of rows) coming[r.itemId] = (coming[r.itemId] || 0) + r.qty;
    const overId = Object.keys(coming).find((id) => before[id].aaya + coming[id] > before[id].gaya);
    if (overId) {
      const pending = { ask: 'confirm', reason: 'over', op: 'add', events: rows };
      const t = before[overId];
      return out(replies.over(overId, t.gaya, t.aaya + coming[overId]), { pending, intent: 'add' });
    }
    if (reason) {
      const pending = { ask: 'confirm', reason, op: 'add', events: rows };
      return out(replies.confirm(rows), { pending, intent: 'add' });
    }
  }
  const events = stamp(state, rows.map((r) => ({ ...r, type: 'add' })), transcript, source);
  const sums = totals(state.booking, [...state.events, ...events]);
  return out(replies.add(rows, sums), { events, intent: 'add' });
}

function saveCorrection(state, change, { transcript, source, confirmed = false }) {
  const batch = lastBatch(state.events, change.itemId);
  if (!batch.length) return out(replies.nothingToCorrect(), { intent: 'correct' });
  const row = change.itemId ? batch.find((r) => r.itemId === change.itemId) : batch[0];
  const qty = change.qty ?? row.qty;
  const damaged = change.damaged ?? row.damaged;
  if (qty <= 0 || damaged > qty) return out(replies.tooManyBroken(), { intent: 'correct' });

  const before = totals(state.booking, state.events)[row.itemId];
  const after = before.aaya - row.qty + qty;
  if (!confirmed && qty > row.qty && after > before.gaya) {
    const pending = {
      ask: 'confirm', reason: 'over', op: 'correct',
      events: [{ type: 'correct', itemId: row.itemId, qty: change.qty, damaged: change.damaged }],
    };
    return out(replies.over(row.itemId, before.gaya, after), { pending, intent: 'correct' });
  }
  const events = stamp(state, [{
    type: 'correct', itemId: row.itemId, qty: change.qty, damaged: change.damaged, targetBatch: row.batch,
  }], transcript, source);
  const sums = totals(state.booking, [...state.events, ...events]);
  const shown = { itemId: row.itemId, qty, damaged, damagedChanged: change.damaged != null };
  return out(replies.correct(shown, sums), { events, intent: 'correct' });
}

function undo(state, transcript, source) {
  const rows = lastBatch(state.events);
  if (!rows.length) return out(replies.nothingToUndo(), { intent: 'undo' });
  const events = stamp(state, [{ type: 'undo', targetBatch: rows[0].batch }], transcript, source);
  const sums = totals(state.booking, [...state.events, ...events]);
  return out(replies.undo(rows, sums), { events, intent: 'undo' });
}

// Asks the question that goes with a `needs`.
function ask(needs, intent) {
  if (needs.ask === 'qty') return out(replies.askQty(needs.itemId), { pending: needs, intent });
  if (needs.ask === 'item') return out(replies.askItem(needs.word), { pending: needs, intent });
  if (needs.ask === 'pick') return out(replies.pick(needs.itemId, needs.options), { pending: needs, intent });
  return out(replies.whichItem(), { pending: needs, intent });
}

// "No" to a question: the reply says what was not done.
function declined(pending) {
  if (pending?.op === 'close') return out(replies.keepOpen(), { intent: 'no' });
  if (pending?.op === 'correct' || pending?.ask === 'which-item') return out(replies.notChanged(), { intent: 'no' });
  return out(replies.cancel(), { intent: 'no' });
}

function answer(state, parsed, meta) {
  const { pending } = state;
  if (parsed.intent === 'no') return declined(pending);
  if (parsed.intent === 'yes') {
    if (pending.ask !== 'confirm') return out(replies.noise(), { pending, unclear: true });
    if (pending.op === 'close') return out(replies.closed(), { intent: 'close', close: true });
    if (pending.op === 'correct') return saveCorrection(state, pending.events[0], { ...meta, confirmed: true });
    return saveAdd(state, pending.events, { ...meta, confirmed: true });
  }
  if (parsed.intent === 'answer-qty') {
    if (!Number.isInteger(parsed.qty) || parsed.qty <= 0) return ask(pending, 'add');
    const row = { type: 'add', itemId: pending.itemId, qty: parsed.qty, damaged: pending.damaged || 0 };
    return saveAdd(state, [...(pending.others || []), row], meta);
  }
  // answer-item
  if (!state.booking.items.some((i) => i.id === parsed.itemId)) return ask(pending, pending.ask === 'which-item' ? 'correct' : 'add');
  if (pending.ask === 'which-item') {
    if (!lastBatch(state.events).some((r) => r.itemId === parsed.itemId)) return ask(pending, 'correct');
    return saveCorrection(state, { itemId: parsed.itemId, qty: pending.qty, damaged: pending.damaged }, meta);
  }
  if (pending.qty === null || pending.qty === undefined) {
    return ask({ ask: 'qty', itemId: parsed.itemId, damaged: pending.damaged || 0, others: pending.others }, 'add');
  }
  const row = { type: 'add', itemId: parsed.itemId, qty: pending.qty, damaged: pending.damaged || 0 };
  return saveAdd(state, [...(pending.others || []), row], meta);
}

export function step(state, transcript, source = 'typed') {
  if (state.booking.status === 'closed') return out(replies.isClosed());
  const parsed = parse(transcript, {
    items: state.booking.items.map((i) => i.id),
    pending: state.pending,
    lastItems: lastBatch(state.events).map((r) => r.itemId),
  });
  const meta = { transcript, source };

  if (parsed.unclear) return out(replies.noise(), { pending: state.pending, unclear: true });
  if (['yes', 'no', 'answer-qty', 'answer-item'].includes(parsed.intent)) {
    return answer(state, parsed, meta);
  }
  if (parsed.intent === 'undo') {
    // "cancel" while a question is open just drops the question.
    return state.pending ? declined(state.pending) : undo(state, transcript, source);
  }
  if (parsed.intent === 'correct' || parsed.intent === 'damage') {
    const change = { ...parsed.events[0] };
    // "nahi, paanch" while confirming a single entry replaces the proposed count.
    const p = state.pending;
    if (p?.ask === 'confirm' && p.op === 'add' && p.events.length === 1) {
      const [row] = p.events;
      return saveAdd(state, [{ ...row, qty: change.qty ?? row.qty, damaged: change.damaged ?? row.damaged }], meta);
    }
    if (parsed.needs) return ask(parsed.needs, 'correct');
    if (parsed.intent === 'damage') {
      const batch = lastBatch(state.events);
      if (batch.length > 1) return ask({ ask: 'which-item', qty: null, damaged: change.damaged }, 'correct');
      if (batch.length) change.damaged += batch[0].damaged;
    }
    return saveCorrection(state, change, meta);
  }
  if (parsed.intent === 'status') {
    const sums = totals(state.booking, state.events);
    return out(replies.status(state.booking, sums), { intent: 'status', pending: state.pending });
  }
  if (parsed.intent === 'close') {
    const { missing } = summaryCounts(state.booking, state.events);
    if (!missing) return out(replies.closed(), { intent: 'close', close: true });
    const pending = { ask: 'confirm', reason: 'close', op: 'close', events: [] };
    return out(replies.closeAsk(missing), { pending, intent: 'close' });
  }
  if (parsed.needs) return ask(parsed.needs, 'add');
  return saveAdd(state, parsed.events, meta);
}

// The AI fallback's answer goes through the same guards. Anything with more
// than one item is read back and needs a "haan" first.
export function stepFromLlm(state, transcript, llm, source = 'voice') {
  const ids = state.booking.items.map((i) => i.id);
  const whole = (n) => Number.isInteger(n) && n > 0;
  const rows = (llm?.events || [])
    .filter((e) => ids.includes(e.itemId) && whole(e.qty))
    .map((e) => ({ type: 'add', itemId: e.itemId, qty: e.qty, damaged: whole(e.damaged) ? e.damaged : 0 }));
  const needs = llm?.needs;
  if (needs?.ask === 'qty' && ids.includes(needs.itemId)) {
    return ask({ ask: 'qty', itemId: needs.itemId, damaged: 0, others: rows }, 'add');
  }
  if (needs?.ask === 'item' && needs.word) {
    const qty = whole(needs.qty) ? needs.qty : null;
    return ask({ ask: 'item', word: String(needs.word).slice(0, 40), qty, damaged: 0, others: rows }, 'add');
  }
  if (!rows.length) return out(replies.noise(), { pending: state.pending, unclear: true });
  return saveAdd(state, rows, { transcript, source, reason: rows.length > 1 ? 'llm' : null });
}
