// IndexedDB via Dexie. The event log is append-only: this module only ever
// adds events, never updates or deletes them.
import Dexie from 'dexie';
import { CATALOG } from './parser/items.js';

export const db = new Dexie('waapsi-ginti');
db.version(1).stores({
  bookings: 'id, createdAt',
  events: '++id, bookingId, [bookingId+seq]',
});
// v2: recordings waiting for internet (not part of the log; removed once processed).
db.version(2).stores({ queued: '++id, bookingId' });

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

// extra: optional { vehicle, supervisor } (printed on the receipt).
export function makeBooking(name, counts, extra = {}) {
  const vehicle = String(extra.vehicle || '').trim().toUpperCase();
  const supervisor = String(extra.supervisor || '').trim();
  return {
    id: newId(),
    name: name.trim(),
    ...(vehicle && { vehicle }),
    ...(supervisor && { supervisor }),
    createdAt: Date.now(),
    status: 'open',
    items: CATALOG.filter((c) => counts[c.id] > 0).map((c) => ({ id: c.id, hi: c.hi, en: c.en, out: counts[c.id] })),
  };
}

// Booking from a voice draft: items may include custom ones.
export const bookingFromDraft = (draft) => ({
  id: newId(),
  name: draft.name.trim(),
  createdAt: Date.now(),
  status: 'open',
  items: draft.items.map(({ id, hi, en, out, custom }) => ({ id, hi, en, out, ...(custom && { custom: true }) })),
});

export const reopenBooking = (id) => db.bookings.update(id, { status: 'open', closedAt: null });

export const seedBooking = () => ({
  ...makeBooking('शर्मा जी की शादी', { kursi: 100, table: 10, plate: 200, gadda: 10, gilaas: 50 }),
  id: 'sharma-ji',
  nameEn: 'Sharma ji ki shaadi',
  vehicle: 'RJ 14 GA 4082',
  supervisor: 'राकेश कुमार',
});

db.on('populate', (tx) => tx.table('bookings').add(seedBooking()));

export const listBookings = () => db.bookings.orderBy('createdAt').reverse().toArray();
export const getBooking = (id) => db.bookings.get(id);
export const addBooking = (booking) => db.bookings.add(booking);
// Receipt details only (vehicle, supervisor); counts always live in the event log.
export const updateBookingDetails = (id, { vehicle, supervisor }) => db.bookings.update(id, {
  vehicle: String(vehicle || '').trim().toUpperCase(),
  supervisor: String(supervisor || '').trim(),
});
export const closeBooking = (id) => db.bookings.update(id, { status: 'closed', closedAt: Date.now() });

export const getEvents = (bookingId) => db.events
  .where('[bookingId+seq]').between([bookingId, Dexie.minKey], [bookingId, Dexie.maxKey]).toArray();

export async function appendEvents(events) {
  const ids = await db.events.bulkAdd(events, { allKeys: true });
  return events.map((e, i) => ({ ...e, id: ids[i] }));
}

export const queueAudio = (bookingId, wav) => db.queued.add({ bookingId, wav, ts: Date.now() });
export const queuedFor = (bookingId) => db.queued.where('bookingId').equals(bookingId).sortBy('id');
export const dropQueued = (id) => db.queued.delete(id);
