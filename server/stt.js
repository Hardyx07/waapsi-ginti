// Speech-to-text adapters. Keys are read here and never sent to the browser.
import { key } from './config.js';

const DEEPGRAM_URL = 'https://api.deepgram.com/v1/listen';
const WISPR_URL = 'https://platform-api.wisprflow.ai/api/v1/dash/api';

// Set after Deepgram rejects keyterms once, so later calls skip them.
let keytermsRejected = false;

async function deepgram(audio, items, env) {
  const params = new URLSearchParams({
    model: env.DEEPGRAM_MODEL || 'nova-3',
    language: env.DEEPGRAM_LANGUAGE || 'hi',
    smart_format: 'false',
    numerals: 'false',
    // (nova-3 rejects `alternatives`; per-word confidence still tells Gemini
    // which words were shaky.)
  });
  const send = (withTerms) => {
    const q = new URLSearchParams(params);
    if (withTerms) for (const term of items.slice(0, 40)) q.append('keyterm', term);
    return fetch(`${DEEPGRAM_URL}?${q}`, {
      method: 'POST',
      headers: { Authorization: `Token ${key('DEEPGRAM_API_KEY', env)}`, 'Content-Type': 'audio/wav' },
      body: audio,
      signal: AbortSignal.timeout(12000),
    });
  };

  let res = await send(items.length > 0 && !keytermsRejected);
  if (res.status === 400 && items.length && !keytermsRejected) {
    keytermsRejected = true;
    console.warn('deepgram: keyterms rejected, retrying without them');
    res = await send(false);
  }
  if (!res.ok) throw new Error(`deepgram ${res.status}`);
  const body = await res.json();
  const alts = body?.results?.channels?.[0]?.alternatives || [];
  const best = alts[0] || {};
  return {
    transcript: best.transcript || '',
    alternatives: [...new Set(alts.slice(1).map((a) => a.transcript).filter(Boolean))],
    unsure: (best.words || []).filter((w) => w.confidence < 0.6).map((w) => w.word),
  };
}

// Wispr Flow REST API (approval-only access). Written from the public docs at
// https://api-docs.wisprflow.ai and NOT tested against the live service.
async function wispr(audio, items, env) {
  const res = await fetch(WISPR_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key('WISPR_API_KEY', env)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audio: Buffer.from(audio).toString('base64'),
      language: ['hi', 'en'],
      context: { app: { type: 'other' }, dictionary_context: items },
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`wispr ${res.status}`);
  const body = await res.json();
  return body.text || body.transcript || '';
}

export function sttProvider(env = process.env) {
  if (key('WISPR_API_KEY', env)) return 'wispr';
  if (key('DEEPGRAM_API_KEY', env)) return 'deepgram';
  return null;
}

export async function transcribe(audio, items, env = process.env) {
  const provider = sttProvider(env);
  if (provider === 'wispr') return { transcript: await wispr(audio, items, env), alternatives: [], unsure: [] };
  if (provider === 'deepgram') return deepgram(audio, items, env);
  const err = new Error('key not set');
  err.status = 400;
  throw err;
}
