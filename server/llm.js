// Gemini fallback parser, used only when the rule parser can't read a sentence.
// It extracts entries; it never sees or produces totals. Every item id it
// returns is checked against the booking before anything is used.
import { key } from './config.js';

const PROMPT = `You read one short spoken sentence from a wedding tent-house supervisor
who is counting rented items as they come back onto the truck. The sentence may be
Hindi (Devanagari or Roman), English or a mix, and may contain Hindi number words
(dedh=1.5, dhai=2.5, saadhe X = X+0.5, sawa X = X+0.25, paune X = X-0.25, darjan=12, sau=100).

Return ONLY the entries the sentence states: which item, how many came back, and how
many of those are broken. Never add up, never compute totals, never guess a number
that was not said.

Items in this booking (use these ids only):
{ITEMS}

Rules:
- qty must be a whole number that was said. If a known item is named without a count,
  set needs = {"ask":"qty","itemId":"<id>"}.
- If a counted thing is not one of the items above, set needs = {"ask":"item","word":"<the word>","qty":<n>}.
- If the sentence is not about counting items, return {"events":[],"needs":null}.

Sentence: {TEXT}`;

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    events: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { itemId: { type: 'STRING' }, qty: { type: 'INTEGER' }, damaged: { type: 'INTEGER' } },
        required: ['itemId', 'qty'],
      },
    },
    needs: {
      type: 'OBJECT',
      nullable: true,
      properties: {
        ask: { type: 'STRING', enum: ['qty', 'item'] },
        itemId: { type: 'STRING' },
        word: { type: 'STRING' },
        qty: { type: 'INTEGER' },
      },
    },
  },
  required: ['events'],
};

const whole = (n) => Number.isInteger(n) && n > 0 && n < 100000;

// Keeps only well-formed entries for known items; an unknown item becomes a question.
export function validate(raw, items) {
  const ids = new Set(items.map((i) => i.id));
  const events = [];
  let needs = null;
  for (const e of Array.isArray(raw?.events) ? raw.events : []) {
    if (!whole(e?.qty)) continue;
    if (!ids.has(e.itemId)) {
      needs ||= { ask: 'item', word: String(e.itemId || '?').slice(0, 40), qty: e.qty };
      continue;
    }
    const damaged = whole(e.damaged) && e.damaged <= e.qty ? e.damaged : 0;
    events.push({ itemId: e.itemId, qty: e.qty, damaged });
  }
  const n = raw?.needs;
  if (!needs && n?.ask === 'qty' && ids.has(n.itemId)) needs = { ask: 'qty', itemId: n.itemId };
  if (!needs && n?.ask === 'item' && n.word) {
    needs = { ask: 'item', word: String(n.word).slice(0, 40), ...(whole(n.qty) && { qty: n.qty }) };
  }
  return { events, needs };
}

export async function parseWithGemini(transcript, items, env = process.env) {
  const apiKey = key('GEMINI_API_KEY', env);
  if (!apiKey) {
    const err = new Error('key not set');
    err.status = 400;
    throw err;
  }
  const clean = items
    .filter((i) => typeof i?.id === 'string')
    .map((i) => ({ id: i.id.slice(0, 20), names: (Array.isArray(i.names) ? i.names : []).map(String).slice(0, 6) }));
  const list = clean.map((i) => `- ${i.id}: ${i.names.join(', ')}`).join('\n');
  const prompt = PROMPT.replace('{ITEMS}', list).replace('{TEXT}', JSON.stringify(transcript));
  const model = env.GEMINI_MODEL || 'gemini-flash-lite-latest';

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: SCHEMA,
      },
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`gemini ${res.status}`);
  const body = await res.json();
  const text = body?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '{}';
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    raw = {};
  }
  return validate(raw, clean);
}
