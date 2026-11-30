// Home screen: create a booking by voice. Pure, like engine.js.
//   "Verma ji ki shaadi, sau kursi, das table, pachaas plate"
// -> read back -> "haan" -> booking. Missing name or items are asked for.
//
// stepNewBooking(state, transcript) -> { reply, pending, draft, create, unclear }
//   state = { pending, draft }   draft = { name, items: [{ id, hi, en, out, custom }] }
//   create = the draft to save (only after a "haan")
import { tokenize } from './parser/normalize.js';
import { canonical, FILLERS, NO, YES } from './parser/lexicon.js';
import { catalogItem, customItemId, findItem } from './parser/items.js';
import { readNumber } from './parser/numbers.js';
import { name as itemName } from './replies.js';

const PREFIX = new Set(['nayi', 'new', 'booking', 'banao', 'bana', 'karo', 'ki', 'ke', 'ka', 'naam', 'name']);
const SKIP = new Set(['aur', 'and', '|', 'gaya', 'tha', 'the', 'bhi', 'hai', 'jayega', 'jayenge', 'jaayega', 'jaayenge', 'chahiye', 'lagega', 'lagenge']);

// Splits a sentence into the booking name (words before the first count) and
// item counts. Words that aren't items become custom items when they have a number.
export function parseNewBooking(transcript) {
  const raw = String(transcript).trim().split(/[\s,;।|]+/).filter(Boolean);
  // Separators are dropped so tokens line up with the raw words.
  const words = tokenize(transcript).map(canonical).filter((w) => w !== '|');
  let start = 0;
  while (start < words.length && ['nayi', 'new', 'booking', 'banao', '|'].includes(words[start])) start += 1;

  let first = words.length;
  for (let i = start; i < words.length; i += 1) {
    if (findItem(words[i]) || readNumber(words, i)) { first = i; break; }
  }
  // Raw words line up with tokens closely enough for the name part.
  const rawStart = raw.length - (words.length - start);
  const nameWords = raw.slice(Math.max(0, rawStart), Math.max(0, rawStart) + (first - start))
    .filter((w) => !PREFIX.has(canonical(tokenize(w)[0] || '')) || (first - start) > 2);
  const name = nameWords.join(' ').replace(/[.,!?]+$/g, '').trim();

  const items = [];
  const missing = [];
  let qty = null;
  let unknown = [];
  const push = (id, n, word) => {
    const known = id ? catalogItem(id) : null;
    const item = known
      ? { id, hi: known.hi, en: known.en, custom: id.startsWith('c-') }
      : { id: customItemId(word), hi: word, en: word, custom: true };
    const existing = items.find((i) => i.id === item.id);
    if (existing) existing.out += n;
    else items.push({ ...item, out: n });
  };
  for (let i = first; i < words.length; i += 1) {
    const w = words[i];
    const num = readNumber(words, i);
    if (num) {
      if (qty !== null && unknown.length) { push(null, qty, unknown.join(' ')); unknown = []; }
      qty = num.value;
      i += num.len - 1;
      continue;
    }
    const id = findItem(w);
    if (id) {
      if (qty === null) missing.push(id);
      else if (Number.isInteger(qty) && qty > 0) push(id, qty);
      qty = null;
      unknown = [];
    } else if (!SKIP.has(w) && qty !== null) {
      unknown.push(raw[rawStart + (i - start)] || w);
    } else if (SKIP.has(w) && qty !== null && unknown.length) {
      push(null, qty, unknown.join(' '));
      qty = null;
      unknown = [];
    }
  }
  if (qty !== null && unknown.length) push(null, qty, unknown.join(' '));
  return { name, items, missing };
}

const list = (items) => items.map((i) => `${i.out} ${i.custom ? i.hi : itemName(i.id)}`).join(', ');

export const bookingReplies = {
  askName: () => 'बुकिंग का नाम क्या है?',
  askItems: (name) => `${name}: कौन सा सामान, कितना गया?`,
  readback: (d) => `${d.name}: ${list(d.items)}। बना दूँ?`,
  created: (d) => `${d.name} की बुकिंग बन गई।`,
  cancel: () => 'ठीक है, नहीं बनाई।',
  noise: () => 'आवाज़ साफ़ नहीं आई। ऐसे बोलो: "वर्मा जी की शादी, सौ कुर्सी, दस टेबल"।',
  missingQty: (id) => `कितनी ${itemName(id)}?`,
};

const result = (reply, extra = {}) => ({ reply, pending: null, draft: null, create: null, unclear: false, ...extra });

function next(draft) {
  if (!draft.name) return result(bookingReplies.askName(), { pending: 'name', draft });
  if (!draft.items.length) return result(bookingReplies.askItems(draft.name), { pending: 'items', draft });
  return result(bookingReplies.readback(draft), { pending: 'confirm', draft });
}

function merge(draft, parsed) {
  const items = draft.items.map((i) => ({ ...i }));
  for (const it of parsed.items) {
    const found = items.find((i) => i.id === it.id);
    if (found) found.out = it.out; // said again: the new number wins
    else items.push(it);
  }
  return { name: draft.name || parsed.name, items };
}

export function stepNewBooking(state, transcript) {
  const draft = state.draft || { name: '', items: [] };
  const words = tokenize(transcript).map(canonical).filter((w) => w !== '|');
  const yes = words.some((w) => YES.has(w)) && words.length <= 3;
  const no = words.some((w) => NO.has(w) || w === 'cancel') && words.length <= 3;

  if (state.pending === 'confirm' && yes) return result(bookingReplies.created(draft), { create: draft });
  if (state.pending && no) return result(bookingReplies.cancel());
  if (state.pending === 'name') {
    const parsed = parseNewBooking(transcript);
    const name = parsed.name || String(transcript).trim();
    return next(merge({ ...draft, name: draft.name || name }, { ...parsed, name }));
  }

  const parsed = parseNewBooking(transcript);
  // "haan bhai chalo" is chatter, not a booking name.
  const meaningful = tokenize(parsed.name).map(canonical).filter((w) => !FILLERS.has(w) && !YES.has(w) && !NO.has(w));
  if (!meaningful.length) parsed.name = '';
  if (!parsed.name && !parsed.items.length) return result(bookingReplies.noise(), { pending: state.pending, draft: state.draft, unclear: true });
  if (parsed.missing.length && !parsed.items.length) return result(bookingReplies.missingQty(parsed.missing[0]), { pending: state.pending, draft: state.draft });
  return next(merge(draft, parsed));
}

// The AI fallback's { name, events } becomes the same draft + read-back.
export function stepFromAiBooking(state, ai) {
  const items = [];
  for (const e of ai?.events || []) {
    const known = e.known ? catalogItem(e.itemId) : null;
    const id = known ? e.itemId : customItemId(e.itemId);
    if (!Number.isInteger(e.qty) || e.qty <= 0 || items.some((i) => i.id === id)) continue;
    items.push(known ? { id, hi: known.hi, en: known.en, custom: false, out: e.qty } : { id, hi: e.itemId, en: e.itemId, custom: true, out: e.qty });
  }
  if (!ai?.name && !items.length) return result(bookingReplies.noise(), { pending: state.pending, draft: state.draft, unclear: true });
  return next(merge(state.draft || { name: '', items: [] }, { name: ai.name || '', items }));
}
