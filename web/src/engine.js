// One utterance in, decisions out. Pure: no storage, no network, no UI.
// The app, `npm test` and the /test page all go through step(), so the guard
// checks (code, not AI) live here.
//
// step(state, transcript, source) -> { events, pending, reply, intent, close, unclear }
//   state  = { booking, events, pending }
//   events = new log rows to append (the log is never edited)
import { parse } from './parser/parse.js';
import { effectiveBooking, lastBatch, lastChange, summaryCounts, totals } from './tally.js';
import { replies } from './replies.js';
import { catalogItem, customItemId, findItem } from './parser/items.js';
import { fold } from './parser/normalize.js';

const out = (reply, extra = {}) => ({
  events: [], pending: null, reply, intent: 'none', close: false, reopen: false, unclear: false, ...extra,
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
  const change = lastChange(state.events);
  if (!change) return out(replies.nothingToUndo(), { intent: 'undo' });
  const rows = change.kind === 'add' ? lastBatch(state.events) : change.rows;
  const events = stamp(state, [{ type: 'undo', targetBatch: change.batch }], transcript, source);
  const after = [...state.events, ...events];
  const sums = totals(state.booking, after);
  if (change.kind === 'item') return out(replies.itemRemoved(rows[0]), { events, intent: 'undo' });
  if (change.kind === 'out') return out(replies.outReverted(rows[0].itemId, sums), { events, intent: 'undo' });
  return out(replies.undo(rows, sums), { events, intent: 'undo' });
}

// ---- changes to the booking itself (always confirmed first) ----

// A new item for this booking: known catalogue item or a custom one.
function proposeItem(state, { itemId, word, qty }, intent = 'add-item') {
  const known = itemId ? catalogItem(itemId) : null;
  const item = known
    ? { itemId, hi: known.hi, en: known.en, custom: Boolean(itemId.startsWith('c-')) }
    : { itemId: customItemId(word), hi: word, en: word, custom: true };
  if (state.booking.items.some((i) => i.id === item.itemId || fold(i.hi) === fold(item.hi))) {
    return out(replies.itemExists(item.hi), { intent });
  }
  if (qty === null || qty === undefined) {
    return out(replies.askItemOut(item.hi), { pending: { ask: 'qty', op: 'item', item, itemId: item.itemId }, intent });
  }
  const pending = { ask: 'confirm', op: 'item', item: { ...item, qty }, events: [] };
  return out(replies.itemAsk(item.hi, qty), { pending, intent });
}

function saveItem(state, item, { transcript, source }) {
  const events = stamp(state, [{ type: 'item', itemId: item.itemId, qty: item.qty, hi: item.hi, en: item.en, custom: item.custom }], transcript, source);
  return out(replies.itemAdded(item.hi, item.qty), { events, intent: 'add-item' });
}

function proposeOut(state, { itemId, qty }) {
  if (!state.booking.items.some((i) => i.id === itemId)) return out(replies.notInBookingAdd(catalogItem(itemId)?.hi || itemId), { intent: 'set-out' });
  const t = totals(state.booking, state.events)[itemId];
  if (t.gaya === qty) return out(replies.outSame(itemId, qty), { intent: 'set-out' });
  const pending = { ask: 'confirm', op: 'out', change: { itemId, qty }, events: [] };
  return out(replies.outAsk(itemId, t.gaya, qty, t.aaya), { pending, intent: 'set-out' });
}

function saveOut(state, { itemId, qty }, { transcript, source }) {
  const events = stamp(state, [{ type: 'out', itemId, qty }], transcript, source);
  const sums = totals(state.booking, [...state.events, ...events]);
  return out(replies.outSet(itemId, qty, sums), { events, intent: 'set-out' });
}

// "baaki sab aa gaya": one entry with everything still out (or one item's rest).
function proposeAllBack(state, itemId) {
  const sums = totals(state.booking, state.events);
  const rows = state.booking.items
    .filter((i) => (!itemId || i.id === itemId) && sums[i.id].baaki > 0)
    .map((i) => ({ type: 'add', itemId: i.id, qty: sums[i.id].baaki, damaged: 0 }));
  if (!rows.length) return out(replies.nothingLeft(itemId), { intent: 'all-back' });
  const pending = { ask: 'confirm', reason: 'all', op: 'add', events: rows };
  return out(replies.allBackAsk(rows), { pending, intent: 'all-back' });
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
  if (pending?.op === 'reopen') return out(replies.staysClosed(), { intent: 'no' });
  if (pending?.op === 'out') return out(replies.notChanged(), { intent: 'no' });
  if (pending?.op === 'correct' || pending?.ask === 'which-item') return out(replies.notChanged(), { intent: 'no' });
  return out(replies.cancel(), { intent: 'no' });
}

function answer(state, parsed, meta) {
  const { pending } = state;
  if (parsed.intent === 'no') return declined(pending);
  if (parsed.intent === 'yes') {
    if (pending.ask !== 'confirm') return out(replies.noise(), { pending, unclear: true });
    if (pending.op === 'close') return out(replies.closed(), { intent: 'close', close: true });
    if (pending.op === 'reopen') return out(replies.reopened(), { intent: 'reopen', reopen: true });
    if (pending.op === 'item') return saveItem(state, pending.item, meta);
    if (pending.op === 'out') return saveOut(state, pending.change, meta);
    if (pending.op === 'correct') return saveCorrection(state, pending.events[0], { ...meta, confirmed: true });
    return saveAdd(state, pending.events, { ...meta, confirmed: true });
  }
  if (parsed.intent === 'answer-qty') {
    if (!Number.isInteger(parsed.qty) || parsed.qty <= 0) return ask(pending, 'add');
    if (pending.op === 'item') return proposeItem(state, { ...pending.item, word: pending.item.hi, qty: parsed.qty });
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

export function step(state0, transcript, source = 'typed') {
  // Items added and गया counts fixed by voice live in the log.
  const state = { ...state0, booking: effectiveBooking(state0.booking, state0.events) };
  const parsed = parse(transcript, {
    items: state.booking.items.map((i) => i.id),
    pending: state.pending,
    lastItems: lastBatch(state.events).map((r) => r.itemId),
  });
  return dispatch(state, parsed, { transcript, source });
}

// Everything after "what was said" -> guards, questions, log rows.
function dispatch(state, parsed, meta) {
  const { transcript, source } = meta;
  const closed = state.booking.status === 'closed';

  if (parsed.intent === 'repeat') return out(state.lastReply || replies.noise(), { intent: 'repeat', pending: state.pending });
  if (parsed.intent === 'reopen') {
    if (!closed) return out(replies.alreadyOpen(), { intent: 'reopen', pending: state.pending });
    return out(replies.reopenAsk(), { pending: { ask: 'confirm', op: 'reopen', events: [] }, intent: 'reopen' });
  }
  if (closed && !(state.pending?.op === 'reopen') && !['status', 'status-one'].includes(parsed.intent)) return out(replies.isClosed());
  if (parsed.intent === 'new-booking') return out(replies.newBookingHome(), { intent: 'new-booking', pending: state.pending });
  if (parsed.intent === 'status-one') {
    const sums = totals(state.booking, state.events);
    if (!sums[parsed.itemId]) return out(replies.notInBookingAdd(catalogItem(parsed.itemId)?.hi || parsed.itemId), { intent: 'status' });
    return out(replies.statusOne(parsed.itemId, sums), { intent: 'status', pending: state.pending });
  }
  if (parsed.intent === 'all-back') return proposeAllBack(state, parsed.itemId);
  if (parsed.intent === 'add-item') return proposeItem(state, parsed);
  if (parsed.intent === 'set-out') return proposeOut(state, parsed);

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
export function stepFromLlm(state0, transcript, llm, source = 'voice') {
  const state = { ...state0, booking: effectiveBooking(state0.booking, state0.events) };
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

// ---- Gemini-first understanding ----
// Gemini reads the sentence with the booking's numbers and the recent talk and
// returns ONE action. The action is turned into the same `parsed` shape the
// rule parser produces, so every guard, question and undo above still applies.
// Gemini never writes totals.
const AGENT_INTENTS = {
  add: 'add', correct: 'correct', damage: 'damage', undo: 'undo', set_out: 'set-out', add_item: 'add-item',
  all_back: 'all-back', status: 'status', close: 'close', reopen: 'reopen', yes: 'yes', no: 'no', repeat: 'repeat',
  new_booking: 'new-booking',
};

const sameRows = (a, b) => {
  const key = (rows) => rows.map((r) => `${r.itemId}:${r.qty}:${r.damaged || 0}`).sort().join('|');
  return key(a) === key(b);
};

export function stepFromAgent(state0, transcript, agent, source = 'voice') {
  const state = { ...state0, booking: effectiveBooking(state0.booking, state0.events) };
  const meta = { transcript, source };
  const ids = state.booking.items.map((i) => i.id);
  const whole = (n) => Number.isInteger(n) && n > 0;
  const items = Array.isArray(agent?.items) ? agent.items : [];
  const first = items[0] || {};
  const action = agent?.action;
  const unsure = agent?.confidence === 'low';
  const noise = () => out(replies.noise(), { pending: state.pending, unclear: true });

  if (!action || action === 'noise') return noise();

  // Impossible or unclear number: ask "13 या 30?" with buttons.
  if (action === 'pick') {
    const opts = (agent.options || []).filter(whole).slice(0, 2);
    if (!ids.includes(first.itemId) || opts.length < 2) return noise();
    return ask({ ask: 'pick', itemId: first.itemId, options: opts, damaged: 0 }, 'add');
  }
  if (action === 'ask_qty') {
    if (!ids.includes(first.itemId)) return noise();
    return ask({ ask: 'qty', itemId: first.itemId, damaged: 0 }, 'add');
  }
  if (action === 'answer') {
    if (!state.pending) return noise();
    if (whole(first.qty) && !first.itemId) return dispatch(state, { intent: 'answer-qty', qty: first.qty }, meta);
    if (ids.includes(first.itemId)) return dispatch(state, { intent: 'answer-item', itemId: first.itemId }, meta);
    if (whole(first.qty)) return dispatch(state, { intent: 'answer-qty', qty: first.qty }, meta);
    return noise();
  }
  // "sab aa gaye bas chaar baaki" sometimes comes back as all_back with a number.
  const act = action === 'all_back' && items.some((e) => whole(e.qty)) ? 'add' : action;
  if (act === 'add') {
    const rules = parse(transcript, { items: ids, pending: state.pending, lastItems: lastBatch(state.events).map((r) => r.itemId) });
    const ruleRows = rules.intent === 'add' && !rules.unclear ? rules.events || [] : [];
    const rows = [];
    for (const e of items) {
      if (!ids.includes(e.itemId)) {
        const word = String(e.word || e.itemId || '').slice(0, 40);
        if (!word) continue;
        return ask({ ask: 'item', word, qty: whole(e.qty) ? e.qty : null, damaged: 0, others: rows }, 'add');
      }
      if (!whole(e.qty)) return ask({ ask: 'qty', itemId: e.itemId, damaged: 0, others: rows }, 'add');
      let damaged = Number.isInteger(e.damaged) && e.damaged >= 0 ? e.damaged : 0;
      // Gemini sometimes drops "ek toota"; the rule parser is exact about it.
      const same = ruleRows.find((r) => r.itemId === e.itemId && r.qty === e.qty);
      if (!damaged && same?.damaged > 0) damaged = same.damaged;
      rows.push({ type: 'add', itemId: e.itemId, qty: e.qty, damaged });
    }
    if (!rows.length) return noise();
    // Cross-check with the rule parser: if it read different numbers, ask first.
    const disagree = ruleRows.length > 0 && !sameRows(ruleRows, rows);
    return saveAdd(state, rows, { ...meta, reason: unsure || disagree ? 'llm' : null });
  }

  const intent = AGENT_INTENTS[act];
  if (!intent) return noise();
  const parsed = { intent };
  if (intent === 'correct' || intent === 'damage') {
    const itemId = ids.includes(first.itemId) ? first.itemId : null;
    const qty = whole(first.qty) ? first.qty : null;
    const damaged = Number.isInteger(first.damaged) && first.damaged >= 0 ? first.damaged : null;
    if (intent === 'damage' && damaged === null) return noise();
    if (intent === 'correct' && qty === null && damaged === null) return noise();
    parsed.events = [{ itemId, qty: intent === 'damage' ? null : qty, damaged }];
    if (intent === 'damage') parsed.events[0].damaged = damaged;
  }
  if (intent === 'set-out') {
    if (!ids.includes(first.itemId) || !whole(first.qty)) return noise();
    Object.assign(parsed, { itemId: first.itemId, qty: first.qty });
  }
  if (intent === 'add-item') {
    const known = catalogItem(first.itemId) ? first.itemId : findItem(fold(String(first.word || first.itemId || '')));
    const word = String(first.word || first.itemId || '').trim().slice(0, 40);
    if (!known && !word) return noise();
    Object.assign(parsed, { itemId: known || null, word, qty: whole(first.qty) ? first.qty : null });
  }
  if (intent === 'all-back') parsed.itemId = ids.includes(first.itemId) ? first.itemId : null;
  if (intent === 'status' && ids.includes(first.itemId)) Object.assign(parsed, { intent: 'status-one', itemId: first.itemId });
  return dispatch(state, parsed, meta);
}
