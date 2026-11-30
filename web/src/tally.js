// The only place totals are computed. Input is the append-only event log.
import { registerCustomItem } from './parser/items.js';

const undoneBatches = (events) => new Set(events.filter((e) => e.type === 'undo').map((e) => e.targetBatch));
const bySeq = (events) => [...events].sort((a, b) => a.seq - b.seq);

// The booking's item list as the log says it is now: items added by voice
// ("dari bhi add karo") and गया counts fixed by voice ("kursi 120 gayi thi").
// Safe to call on a booking that already went through it.
export function bookingItems(booking, events = []) {
  const undone = undoneBatches(events);
  const items = booking.items.map((i) => ({ ...i }));
  for (const e of bySeq(events)) {
    if (undone.has(e.batch)) continue;
    if (e.type === 'item') {
      if (e.custom) registerCustomItem(e.itemId, e.hi, e.en);
      if (!items.some((i) => i.id === e.itemId)) items.push({ id: e.itemId, hi: e.hi, en: e.en, out: e.qty, custom: Boolean(e.custom) });
    } else if (e.type === 'out') {
      const item = items.find((i) => i.id === e.itemId);
      if (item) item.out = e.qty;
    }
  }
  return items;
}

export const effectiveBooking = (booking, events) => ({ ...booking, items: bookingItems(booking, events) });

// Latest change that "pichhla hatao" can undo: an add batch, an added item or a fixed गया.
export function lastChange(events) {
  const undone = undoneBatches(events);
  const last = bySeq(events).findLast((e) => ['add', 'item', 'out'].includes(e.type) && !undone.has(e.batch));
  if (!last) return null;
  return { batch: last.batch, kind: last.type, rows: events.filter((e) => e.batch === last.batch) };
}

// Active add rows after applying undo and correct events.
export function activeRows(events) {
  const ordered = [...events].sort((a, b) => a.seq - b.seq);
  const undone = new Set(ordered.filter((e) => e.type === 'undo').map((e) => e.targetBatch));
  const rows = [];
  for (const e of ordered) {
    if (e.type === 'add' && !undone.has(e.batch)) {
      rows.push({ batch: e.batch, itemId: e.itemId, qty: e.qty, damaged: e.damaged || 0 });
    } else if (e.type === 'correct') {
      const row = rows.find((r) => r.batch === e.targetBatch && r.itemId === e.itemId);
      if (!row) continue;
      if (e.qty != null) row.qty = e.qty;
      if (e.damaged != null) row.damaged = e.damaged;
    }
  }
  return rows;
}

// Batches whose add rows were replaced (corrected) or removed (undone).
export function changedBatches(events) {
  const undone = new Set(events.filter((e) => e.type === 'undo').map((e) => e.targetBatch));
  const corrected = new Set(events.filter((e) => e.type === 'correct').map((e) => e.targetBatch));
  return { undone, corrected };
}

// { itemId: { gaya, aaya, toota, baaki } } for every item in the booking.
export function totals(booking, events) {
  const sums = Object.fromEntries(
    bookingItems(booking, events).map((i) => [i.id, { gaya: i.out, aaya: 0, toota: 0, baaki: i.out }]),
  );
  for (const row of activeRows(events)) {
    const t = sums[row.itemId];
    if (!t) continue;
    t.aaya += row.qty;
    t.toota += row.damaged;
    t.baaki = t.gaya - t.aaya;
  }
  return sums;
}

export function summaryCounts(booking, events) {
  const all = Object.values(totals(booking, events));
  return {
    missing: all.reduce((n, t) => n + Math.max(0, t.baaki), 0),
    damaged: all.reduce((n, t) => n + t.toota, 0),
    extra: all.reduce((n, t) => n + Math.max(0, -t.baaki), 0),
  };
}

// Rows of the most recent active add batch (optionally the latest one with itemId).
export function lastBatch(events, itemId = null) {
  const rows = activeRows(events);
  const found = itemId ? rows.findLast((r) => r.itemId === itemId) : rows.at(-1);
  return found ? rows.filter((r) => r.batch === found.batch) : [];
}
