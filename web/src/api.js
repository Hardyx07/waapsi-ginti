// Talks to our own server only. Keys stay on the server.

export const OFFLINE_CONFIG = { stt: 'browser', llm: false };

export async function fetchConfig() {
  try {
    const res = await fetch('/api/config');
    if (!res.ok) throw new Error(res.status);
    const cfg = await res.json();
    return { stt: cfg.stt || 'browser', llm: Boolean(cfg.llm) };
  } catch {
    return OFFLINE_CONFIG;
  }
}

async function call(url, options, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
    return body;
  } finally {
    clearTimeout(timer);
  }
}

// audio: Blob (16 kHz mono WAV). Returns the transcript string.
export async function transcribe(audio, itemNames) {
  const query = new URLSearchParams({ items: itemNames.join(',') });
  const body = await call(`/api/stt?${query}`, {
    method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: audio,
  }, 15000);
  const transcript = String(body.transcript || '');
  lastStt = { transcript, alternatives: body.alternatives || [], unsure: body.unsure || [] };
  return transcript;
}

// Deepgram's other guesses for the last recording (sent along to Gemini).
let lastStt = { transcript: '', alternatives: [], unsure: [] };
export const sttDetail = (text) => (lastStt.transcript === text ? lastStt : { alternatives: [], unsure: [] });

// Gemini-first: one action for the sentence, given the booking's numbers and
// the recent talk. Returns { action, items, options, confidence, heard }.
export function parseWithAgent(transcript, context) {
  const items = context.items.map((i) => ({ id: i.id, names: i.names }));
  return call('/api/parse', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript, items, kind: 'agent', context }),
  }, 14000);
}

// Home screen AI fallback: { name, events: [{ itemId, qty, known }] }.
export function parseBookingWithAi(transcript, catalog) {
  const items = catalog.map((i) => ({ id: i.id, names: [i.hi, i.en] }));
  return call('/api/parse', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ transcript, items, kind: 'booking' }),
  }, 12000);
}

// AI fallback parser. Returns { events:[{itemId, qty, damaged}], needs }.
export function parseWithAi(transcript, booking) {
  const items = booking.items.map((i) => ({ id: i.id, names: [i.hi, i.en] }));
  return call('/api/parse', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ transcript, items }),
  }, 12000);
}
