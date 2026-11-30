// What Gemini sees for one sentence: every item with its numbers, the last few
// exchanges, the open question and the speech engine's other guesses. Pure.
import { effectiveBooking, totals } from './tally.js';
import { catalogItem } from './parser/items.js';

export function agentContext(state, history = [], stt = null) {
  const booking = effectiveBooking(state.booking, state.events);
  const sums = totals(booking, state.events);
  const items = booking.items.map((i) => ({
    id: i.id,
    names: [i.hi, i.en, ...(catalogItem(i.id)?.aliases.split(' ').slice(0, 4) || [])].filter(Boolean),
    gaya: sums[i.id]?.gaya, aaya: sums[i.id]?.aaya, baaki: sums[i.id]?.baaki, toota: sums[i.id]?.toota,
  }));
  const p = state.pending;
  const pending = p ? { question: state.lastReply || '', ask: p.ask, itemId: p.itemId, options: p.options } : null;
  return { items, history, pending, alternatives: stt?.alternatives || [], unsure: stt?.unsure || [] };
}
