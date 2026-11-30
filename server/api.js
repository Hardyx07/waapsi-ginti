// The three API calls, independent of any web framework. Used by the Express
// server (server/index.js) and by the Netlify function (netlify/functions/api.mjs).
// Each returns { status, body }. Keys are read from env here and never returned.
import dns from 'node:dns';
import net from 'node:net';
import { publicConfig } from './config.js';
import { transcribe } from './stt.js';
import { parseWithGemini } from './llm.js';

// Many Indian networks (NAT64/IPv6 mobile and home ISPs) hand out IPv6 addresses
// that can't be reached from Docker; Node's 250 ms IPv6->IPv4 fallback then
// times out ("fetch failed"). Prefer IPv4 and give each attempt longer.
dns.setDefaultResultOrder('ipv4first');
net.setDefaultAutoSelectFamilyAttemptTimeout?.(2500);

const ok = (body) => ({ status: 200, body });
const fail = (status, error) => ({ status, body: { error } });

export const handleConfig = (env = process.env) => ok(publicConfig(env));

// Item names arrive as ?items=कुर्सी,kursi,... and are used as speech hints.
const itemHints = (raw) => String(raw || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 40);

export async function handleStt(audio, itemsQuery, env = process.env) {
  if (!audio || audio.length < 100) return fail(400, 'no audio');
  try {
    const { transcript, alternatives, unsure } = await transcribe(audio, itemHints(itemsQuery), env);
    const seconds = Math.max(0, (audio.length - 44) / 32000).toFixed(1);
    console.log(`stt: ${(audio.length / 1024).toFixed(0)} KB (~${seconds} s) -> ${JSON.stringify(transcript)}`);
    if (alternatives.length || unsure.length) console.log(`stt: alternatives ${JSON.stringify(alternatives)} unsure ${JSON.stringify(unsure)}`);
    return ok({ transcript, alternatives, unsure });
  } catch (err) {
    if (err.status === 400) return fail(400, err.message);
    console.warn('stt failed:', err.message, err.cause?.code || '');
    return fail(502, 'stt failed');
  }
}

export async function handleParse(body, env = process.env) {
  const { transcript, items, kind, context } = body || {};
  if (typeof transcript !== 'string' || !transcript.trim() || !Array.isArray(items)) {
    return fail(400, 'transcript and items required');
  }
  try {
    return ok(await parseWithGemini(transcript.slice(0, 500), items.slice(0, 40), env, ['booking', 'agent'].includes(kind) ? kind : 'count', context));
  } catch (err) {
    if (err.status === 400) return fail(400, err.message);
    console.warn('parse failed:', err.message, err.cause?.code || '');
    return fail(502, 'parse failed');
  }
}
