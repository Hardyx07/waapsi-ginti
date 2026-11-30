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

let thinkingRejected = false;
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

// Home screen: "Verma ji ki shaadi, sau kursi, das table" -> booking name + what went out.
const BOOKING_PROMPT = `A tent-house owner is creating a booking by voice. The sentence gives the
booking's name (usually a family or event, e.g. "Verma ji ki shaadi") and how many of each item
went out. It may be Hindi (Devanagari or Roman), English or a mix, with Hindi number words
(dedh=1.5, dhai=2.5, darjan=12, sau=100).

Known items (use these ids when the thing matches):
{ITEMS}

Return {"name": "<booking name exactly as spoken, or empty>", "events": [{"itemId": "<id>", "qty": <whole number>}]}.
For a thing that is not a known item, use its spoken word as itemId. Never invent numbers.

Sentence: {TEXT}`;

const BOOKING_SCHEMA = {
  type: 'OBJECT',
  properties: {
    name: { type: 'STRING' },
    events: {
      type: 'ARRAY',
      items: { type: 'OBJECT', properties: { itemId: { type: 'STRING' }, qty: { type: 'INTEGER' } }, required: ['itemId', 'qty'] },
    },
  },
  required: ['events'],
};

// Booking result: known ids kept, other words kept as custom items, whole counts only.
export function validateBooking(raw, items) {
  const ids = new Set(items.map((i) => i.id));
  const events = (Array.isArray(raw?.events) ? raw.events : [])
    .filter((e) => typeof e?.itemId === 'string' && e.itemId.trim() && whole(e.qty))
    .map((e) => ({ itemId: e.itemId.trim().slice(0, 40), qty: e.qty, known: ids.has(e.itemId) }));
  return { name: String(raw?.name || '').trim().slice(0, 80), events };
}


// ---- Agent mode: Gemini reads every sentence first, with full context ----
// It picks ONE action; the app's engine applies it with the usual guards.
const AGENT_PROMPT = `You are the ears of "Waapsi Ginti", a voice tally app for an Indian wedding
tent-house. After an event the supervisor stands at the truck and SAYS what came back, in noisy
surroundings. Your job: understand what he meant and choose exactly ONE action.

The text comes from speech-to-text in a noisy place. It is often WRONG in predictable ways:
- item names misheard as similar sounds (see the sound-alike list) or written in English,
  Roman Hindi or Devanagari;
- Hindi numbers misheard: saath (with) vs saat (7), do (give) vs do (2), dus/das (10), tees/tis (30),
  bees/bis (20), chaalis (40), pachaas (50), sau (100), dedh=1.5, dhai=2.5, saadhe X = X+0.5,
  sawa X = X+0.25, paune X = X-0.25, darjan=12; "ek do" can mean 1-2 (a guess, ask);
- filler words, repeated words, half words, other people talking.
Use the booking's numbers to pick the sensible reading. Several alternative transcripts may be
given; choose the one that fits the booking best.

BOOKING ITEMS (id: names | went out (gaya) / came back (aaya) / still out (baaki) / broken):
{ITEMS}

SOUND-ALIKES (heard -> item id):
{SOUNDS}

RECENT CONVERSATION (oldest first):
{HISTORY}

OPEN QUESTION the app just asked (answer it if the sentence is a reply): {PENDING}

ACTIONS (choose one):
- add: items came back. items=[{itemId, qty, damaged}]. damaged = how many of THOSE are broken
  ("ek toota", "teen toote", "do tooti hain", "one broken") - ALWAYS fill it, 0 if none said.
  "aur 5" / "5 aur" after talking about an item = add 5 of that item.
  "do gadde kam aaye" with 10 gadde still out means the rest minus 2 came back = add 8.
- correct: fix the LAST saved entry ("nahi 12 thi", "galat, 15 karo"). items=[{itemId?, qty?, damaged?}].
  If ONE sentence states AND corrects a count ("bees kursi, nahi nahi baarah"), that is add with
  the corrected number (12), not correct.
- damage: some of the last entry were broken ("do toot gayi"). items=[{itemId?, damaged}].
- undo: remove the last entry ("pichla hatao", "cancel karo", "galti ho gayi hatao").
- set_out: change how many WENT OUT ("kursi 120 gayi thi"). items=[{itemId, qty}].
- add_item: a new item that is not in the booking ("dari bhi add karo, 20 gayi thi"). items=[{itemId or word, qty}].
- all_back: everything still out came back ("baaki sab aa gaya"); items=[{itemId}] for one item only.
  "table sab aa gaye bas chaar baaki" = add with qty = table baaki minus 4 (NOT all_back).
- status: "kya reh gaya", "kitna baaki"; items=[{itemId}] when asking about one item.
- close: finish / close the booking. reopen: open it again.
- yes / no: reply to the open question. answer: reply to an open qty/item question, items=[{qty}] or [{itemId}].
- repeat: "phir se bolo". new_booking: wants a new booking.
- pick: a number is unclear or impossible (e.g. "tees" heard but only 20 are still out: maybe 13 or 30).
  items=[{itemId}], options=[two likely numbers]. Prefer pick over guessing.
- ask_qty: an item was named with no number. items=[{itemId}].
- noise: the text is noise, unrelated chatter, or you cannot tell what was meant. NEVER guess from noise.

RULES:
- Use only item ids from BOOKING ITEMS, except add_item and an unknown item in add (then put the spoken word in "word").
- qty is a whole number actually meant (after fixing mishearings). Never invent numbers.
- More than baaki is allowed only if clearly said; if it looks like a mishearing, use pick.
- confidence = "low" if you had to guess a mishearing or the text is messy; "high" only when clear.
- word = the spoken word for the item, copied from the sentence (short).
- heard = the sentence as you understood it, short, in Roman Hindi.

SENTENCE (best transcript): {TEXT}
{ALTS}`;

const AGENT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    action: {
      type: 'STRING',
      enum: ['add', 'correct', 'damage', 'undo', 'set_out', 'add_item', 'all_back', 'status', 'close', 'reopen',
        'yes', 'no', 'answer', 'repeat', 'new_booking', 'pick', 'ask_qty', 'noise'],
    },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { itemId: { type: 'STRING' }, word: { type: 'STRING' }, qty: { type: 'INTEGER' }, damaged: { type: 'INTEGER' } },
      },
    },
    options: { type: 'ARRAY', items: { type: 'INTEGER' } },
    confidence: { type: 'STRING', enum: ['high', 'low'] },
    heard: { type: 'STRING' },
  },
  required: ['action', 'confidence'],
};

// Common mishearings of item names by speech-to-text, added to each item's own names.
const MISHEARD = {
  kursi: 'cursive, kursee, kurshi, khursi, kusi, course see', table: 'tabel, tebal, tablet, mez', plate: 'plet, plait, thali',
  gadda: 'gaddha, gada, godda, gudda, gadde', gilaas: 'glass, gilas, gelas', dari: 'dairy, daddy, dhari, darri, sorry',
  shamiyana: 'shamiana, shamyana', kanat: 'kanaat, canat', pankha: 'panka, punkah', cooler: 'kular, kooler',
  light: 'lite, lait', chadar: 'chaddar, chadder', takiya: 'takia, takeya', rajai: 'razai, rajaai',
};

const str = (v, n) => String(v ?? '').slice(0, n);
const num = (v) => (Number.isFinite(v) ? v : '?');

function agentPrompt(transcript, ctx, items) {
  const rows = (Array.isArray(ctx?.items) ? ctx.items : []).slice(0, 40);
  const list = rows.map((i) => `- ${str(i.id, 20)}: ${(Array.isArray(i.names) ? i.names : []).map((x) => str(x, 30)).slice(0, 8).join(', ')} | gaya ${num(i.gaya)} / aaya ${num(i.aaya)} / baaki ${num(i.baaki)} / toota ${num(i.toota)}`).join('\n')
    || items.map((i) => `- ${i.id}: ${i.names.join(', ')}`).join('\n');
  const ids = rows.length ? rows.map((i) => str(i.id, 20)) : items.map((i) => i.id);
  const sounds = ids.filter((id) => MISHEARD[id]).map((id) => `- ${MISHEARD[id]} -> ${id}`).join('\n') || '- (none)';
  const history = (Array.isArray(ctx?.history) ? ctx.history : []).slice(-4)
    .map((h) => `- supervisor: ${JSON.stringify(str(h.said, 200))}\n  app: ${JSON.stringify(str(h.reply, 200))}`).join('\n') || '- (start)';
  const p = ctx?.pending;
  const pending = p ? JSON.stringify({ question: str(p.question, 200), ask: str(p.ask, 20), itemId: str(p.itemId, 20), options: Array.isArray(p.options) ? p.options.slice(0, 2) : undefined }) : 'none';
  const alts = (Array.isArray(ctx?.alternatives) ? ctx.alternatives : []).map((a) => str(a, 300)).filter((a) => a && a !== transcript).slice(0, 3);
  const unsure = (Array.isArray(ctx?.unsure) ? ctx.unsure : []).map((w) => str(w, 30)).slice(0, 10);
  const extra = [
    alts.length ? `OTHER POSSIBLE TRANSCRIPTS: ${alts.map((a) => JSON.stringify(a)).join(' | ')}` : '',
    unsure.length ? `WORDS THE SPEECH ENGINE WAS UNSURE ABOUT: ${unsure.join(', ')}` : '',
  ].filter(Boolean).join('\n');
  return AGENT_PROMPT.replace('{ITEMS}', list).replace('{SOUNDS}', sounds).replace('{HISTORY}', history)
    .replace('{PENDING}', pending).replace('{TEXT}', JSON.stringify(transcript)).replace('{ALTS}', extra);
}

const AGENT_ACTIONS = new Set(AGENT_SCHEMA.properties.action.enum);
export function validateAgent(raw) {
  const action = AGENT_ACTIONS.has(raw?.action) ? raw.action : 'noise';
  const int = (n) => (Number.isInteger(n) && n >= 0 && n < 100000 ? n : undefined);
  const items = (Array.isArray(raw?.items) ? raw.items : []).slice(0, 20).map((e) => ({
    itemId: e?.itemId ? str(e.itemId, 40) : undefined,
    word: e?.word ? str(e.word, 40) : undefined,
    qty: int(e?.qty), damaged: int(e?.damaged),
  }));
  const options = (Array.isArray(raw?.options) ? raw.options : []).filter((n) => int(n) > 0).slice(0, 2);
  return { action, items, options, confidence: raw?.confidence === 'high' ? 'high' : 'low', heard: str(raw?.heard, 200) };
}

export async function parseWithGemini(transcript, items, env = process.env, kind = 'count', ctx = null) {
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
  const booking = kind === 'booking';
  const agent = kind === 'agent';
  const prompt = agent ? agentPrompt(transcript, ctx, clean)
    : (booking ? BOOKING_PROMPT : PROMPT).replace('{ITEMS}', list).replace('{TEXT}', JSON.stringify(transcript));
  const model = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

  const send = (thinking) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: agent ? AGENT_SCHEMA : booking ? BOOKING_SCHEMA : SCHEMA,
        ...(thinking && { thinkingConfig: { thinkingLevel: 'low' } }),
      },
    }),
    signal: AbortSignal.timeout(12000),
  });
  // A little thinking helps with messy speech; models without it reject the field.
  let res = await send(agent && !thinkingRejected);
  if (res.status === 400 && agent && !thinkingRejected) {
    thinkingRejected = true;
    console.warn('gemini: thinkingLevel rejected, retrying without it');
    res = await send(false);
  }
  // Google sometimes answers 503 (busy) or 429 (rate limit): one quick retry.
  if (res.status === 503 || res.status === 429) {
    await new Promise((ok) => setTimeout(ok, 700));
    res = await send(agent && !thinkingRejected);
  }
  if (!res.ok) throw new Error(`gemini ${res.status}`);
  const body = await res.json();
  const text = body?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '{}';
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    raw = {};
  }
  if (agent) return validateAgent(raw);
  return booking ? validateBooking(raw, clean) : validate(raw, clean);
}
