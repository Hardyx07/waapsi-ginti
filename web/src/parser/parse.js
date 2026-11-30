// Pure parser: transcript -> { intent, events, needs, unclear }.
// It never computes totals and never touches storage.
import { tokenize } from './normalize.js';
import { canonical, CORRECTION_STARTERS, DAMAGE, FILLERS, NO, SEPARATORS, YES } from './lexicon.js';
import { catalogItem, findItem } from './items.js';
import { isMultiplier, readNumber, soundAlike } from './numbers.js';

const UNDO = /\b(hatao|undo|cancel)\b/;
const STATUS = /\bkya (kya )?(reh|bacha|baaki)\b|\bkitna (kya )?(baaki|bacha|reh)\b|\breh gaya\b|\bstatus\b|\bbaaki kya\b/;
const CLOSE = /\bbooking (ko )?band\b|\bband (kar|karo)\b|\bkhatam\b|\bclose\b/;
const REPEAT = /\bphir se bolo\b|\bdobara bolo\b|\bphir bolo\b|\brepeat\b|\bkya bola\b|^dobara$|^phir se$/;
const REOPEN = /\bkholo\b|\breopen\b|\bopen karo\b/;
const NEW_BOOKING = /\b(nayi|new) booking\b|\bbooking banao\b/;
const ALL_BACK = /\bbaaki sab\b|\bsab (kuch )?(aa|aaye|wapas)\b/;
const WENT_OUT = /\b(gaya|bheja|went)\b.*\b(tha|the)\b|\bwent out\b/;
const CAME_BACK = /\b(aa|aaye|wapas|back)\b/;

const result = (intent, extra = {}) => ({ intent, events: [], needs: null, unclear: false, ...extra });
const unclear = () => result('none', { unclear: true });

// Turns words into typed tokens: num, item, dmg, sep, word. Fillers vanish.
function classify(words, { bareDo = false } = {}) {
  // "do" is 2 only before an item, a multiplier, a damage word or "tha";
  // otherwise it is the verb ("jod do").
  const doIsNumber = (i) => {
    const next = words[i + 1];
    if (words[i - 1] === 'se') return true;
    if (next === undefined || next === '|') return bareDo && words.filter((w) => w !== '|').length === 1;
    return Boolean(findItem(next)) || isMultiplier(next) || DAMAGE.has(next) || next === 'tha';
  };
  const tokens = [];
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const num = readNumber(words, i, doIsNumber);
    if (num) {
      const alt = num.len === 1 ? soundAlike(word) : null;
      tokens.push({ kind: 'num', value: num.value, ...(alt !== null && { alt }) });
      i += num.len - 1;
    } else if (findItem(word)) tokens.push({ kind: 'item', id: findItem(word), word });
    else if (DAMAGE.has(word)) tokens.push({ kind: 'dmg' });
    else if (SEPARATORS.has(word)) tokens.push({ kind: 'sep', word });
    else if (!FILLERS.has(word) && !YES.has(word) && !NO.has(word) && word !== 'do') {
      tokens.push({ kind: 'word', word });
    }
  }
  return tokens;
}

// Pairs numbers with items and attaches damage counts.
function pair(tokens) {
  const entries = []; // { itemId|null, qty|null, damaged, word }
  let cur = { itemId: null, qty: null, word: null, alt: null, spoken: null };
  let orphanDamage = 0;
  let bad = false;
  let loose = false;

  const reset = () => { cur = { itemId: null, qty: null, word: null, alt: null, spoken: null }; };
  const emit = () => {
    entries.push({ itemId: cur.itemId, qty: cur.qty, damaged: 0, word: null, alt: cur.alt, spoken: cur.spoken });
    reset();
  };
  const flush = () => {
    if (cur.itemId) entries.push({ itemId: cur.itemId, qty: null, damaged: 0, word: null, spoken: cur.spoken });
    else if (cur.qty !== null && cur.word) entries.push({ itemId: null, qty: cur.qty, damaged: 0, word: cur.word });
    else if (cur.qty !== null) loose = true;
    reset();
  };
  const attach = (count, itemId) => {
    if (!Number.isInteger(count)) { bad = true; return; }
    const target = itemId ? entries.findLast((e) => e.itemId === itemId) : entries.at(-1);
    if (target) target.damaged += count;
    else if (itemId) entries.push({ itemId, qty: count, damaged: count, word: null });
    else orphanDamage += count;
  };

  for (let i = 0; i < tokens.length; i += 1) {
    const [t, next, after] = [tokens[i], tokens[i + 1], tokens[i + 2]];
    if (t.kind === 'num' && next?.kind === 'dmg') {
      flush();
      const named = after?.kind === 'item' ? after.id : null; // "one broken chair"
      attach(t.value, named);
      i += named ? 2 : 1;
    } else if (t.kind === 'num' && next?.kind === 'item' && after?.kind === 'dmg') {
      flush();
      attach(t.value, next.id); // "ek kursi tooti"
      i += 2;
    } else if (t.kind === 'dmg') {
      flush();
      if (next?.kind === 'num' && after?.kind !== 'item') { attach(next.value, null); i += 1; }
      else bad = true; // "broken" without a count: ask again instead of guessing
    } else if (t.kind === 'num') {
      if (cur.qty !== null) flush();
      cur.qty = t.value;
      cur.alt = t.alt ?? null;
      if (cur.itemId) emit();
    } else if (t.kind === 'item') {
      if (cur.itemId) flush();
      cur.itemId = t.id;
      cur.spoken = t.word;
      if (cur.qty !== null) emit();
    } else if (t.kind === 'sep') {
      // "paanch aur kursi" means five more chairs: keep the number.
      const moreOf = t.word === 'aur' && cur.qty !== null && !cur.word && next?.kind === 'item';
      if (!moreOf) flush();
    } else cur.word = t.word;
  }
  flush();
  return { entries, orphanDamage, bad, loose };
}

function parseCorrection(words, ctx) {
  const tokens = classify(words.slice(1), { bareDo: true });
  let qty = null;
  let damaged = null;
  let itemId = null;
  tokens.forEach((t, i) => {
    if (t.kind === 'item') itemId = t.id;
    if (t.kind !== 'num') return;
    const isDamage = tokens[i + 1]?.kind === 'dmg' || tokens[i - 1]?.kind === 'dmg';
    if (isDamage) damaged = t.value;
    else qty = t.value; // last number wins: "bees nahi atthara"
  });
  if (qty === null && damaged === null) return null;
  if ([qty, damaged].some((v) => v !== null && !Number.isInteger(v))) return unclear();
  const event = { type: 'correct', itemId, qty, damaged };
  const several = (ctx.lastItems?.length || 0) > 1;
  const needs = !itemId && several ? { ask: 'which-item', qty, damaged } : null;
  return result('correct', { events: [event], needs });
}

function parseAnswer(words, pending) {
  const tokens = classify(words, { bareDo: true });
  const nums = tokens.filter((t) => t.kind === 'num');
  const items = tokens.filter((t) => t.kind === 'item');
  if (!nums.length && !items.length) {
    if (words.some((w) => NO.has(w))) return result('no');
    if (words.some((w) => YES.has(w))) return result('yes');
  }
  if ((pending.ask === 'qty' || pending.ask === 'pick') && nums.length === 1 && !items.length) {
    return result('answer-qty', { qty: nums[0].value });
  }
  if ((pending.ask === 'item' || pending.ask === 'which-item') && items.length === 1 && !nums.length) {
    return result('answer-item', { itemId: items[0].id });
  }
  return null;
}

// ctx: { items: [booking item ids], pending: needs|null, lastItems: [ids in last add batch] }
export function parse(transcript, ctx = {}) {
  const words = tokenize(transcript).map(canonical);
  const spoken = words.filter((w) => w !== '|');
  if (!spoken.length) return unclear();
  const text = spoken.join(' ');

  if (UNDO.test(text)) return result('undo', { events: [{ type: 'undo' }] });
  if (CORRECTION_STARTERS.has(spoken[0])) {
    const correction = parseCorrection(spoken, ctx);
    if (correction) return correction;
  }
  const tokens = classify(words);
  const itemTokens = tokens.filter((t) => t.kind === 'item');
  const numbers = tokens.filter((t) => t.kind === 'num');
  const unknown = tokens.filter((t) => t.kind === 'word').map((t) => t.word).join(' ');

  if (STATUS.test(text)) {
    const ids = [...new Set(itemTokens.map((t) => t.id))];
    return ids.length === 1 ? result('status-one', { itemId: ids[0] }) : result('status');
  }
  if (REPEAT.test(text)) return result('repeat');
  if (REOPEN.test(text)) return result('reopen');
  if (CLOSE.test(text)) return result('close');
  if (NEW_BOOKING.test(text)) return result('new-booking');
  if (ctx.pending) {
    const answer = parseAnswer(spoken, ctx.pending);
    if (answer) return answer;
  }

  // "baaki sab aa gaya" / "baaki sab kursi aa gayi": everything still out came back.
  if (ALL_BACK.test(text) && !numbers.length) {
    const ids = [...new Set(itemTokens.map((t) => t.id))];
    if (ids.length <= 1) return result('all-back', { itemId: ids[0] ?? null });
  }

  // "dari bhi add karo, 20 gayi thi": a new item for this booking.
  const wentOut = WENT_OUT.test(text) && !CAME_BACK.test(text);
  const asksToAdd = spoken.some((w) => ['add', 'jodo', 'likho'].includes(w)) || wentOut;
  if ((spoken.includes('bhi') && asksToAdd) || /\bbooking mein\b.*\b(add|jodo)\b/.test(text)) {
    let what = null;
    if (itemTokens.length === 1) what = { itemId: itemTokens[0].id, word: itemTokens[0].word };
    else if (!itemTokens.length && unknown) what = { itemId: null, word: unknown };
    if (what && numbers.length <= 1) {
      const qty = numbers[0]?.value ?? null;
      if (qty !== null && (!Number.isInteger(qty) || qty <= 0)) return unclear();
      return result('add-item', { ...what, qty });
    }
  }

  // "kursi 120 gayi thi": what went out was different.
  if (wentOut && itemTokens.length === 1 && numbers.length === 1) {
    const qty = numbers[0].value;
    if (!Number.isInteger(qty) || qty < 0) return unclear();
    return result('set-out', { itemId: itemTokens[0].id, qty });
  }

  const { entries, orphanDamage, bad, loose } = pair(tokens);
  if (bad || loose) return unclear();
  if (!entries.length) {
    if (!orphanDamage) return unclear();
    // "unmein se ek tooti" on its own refers to the previous entry.
    return result('damage', { events: [{ type: 'correct', itemId: null, qty: null, damaged: orphanDamage }] });
  }

  const inBooking = (id) => !ctx.items || ctx.items.includes(id);
  const good = [];
  const problems = [];
  for (const e of entries) {
    if (!e.itemId || !inBooking(e.itemId)) {
      const word = e.word || e.spoken || catalogItem(e.itemId)?.hi;
      problems.push({ ask: 'item', word, qty: e.qty, damaged: e.damaged, knownId: e.itemId || null });
    } else if (e.qty === null || !Number.isInteger(e.qty) || e.qty <= 0) {
      problems.push({ ask: 'qty', itemId: e.itemId, damaged: e.damaged });
    } else if (e.alt != null) {
      problems.push({ ask: 'pick', itemId: e.itemId, options: [e.qty, e.alt], damaged: e.damaged });
    } else good.push({ type: 'add', itemId: e.itemId, qty: e.qty, damaged: e.damaged });
  }
  if (problems.length > 1) return unclear();
  if (problems.length) {
    const [problem] = problems;
    if (problem.ask === 'item' && problem.qty !== null && !Number.isInteger(problem.qty)) return unclear();
    // Hold the rest of the sentence so it saves as one batch once answered.
    return result('add', { needs: { ...problem, others: good } });
  }
  return result('add', { events: good });
}
