// Before/after: messy spoken sentences through the rule parser alone vs
// Gemini-first (live API). Needs GEMINI_API_KEY in ../.env; key never printed.
//   node agent-eval.mjs
import { readFileSync } from 'node:fs';
import { step, stepFromAgent } from '../web/src/engine.js';
import { agentContext } from '../web/src/agentContext.js';
import { parseWithGemini } from '../server/llm.js';

const env = { ...process.env };
try {
  for (const line of readFileSync(new URL('../.env', import.meta.url), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !env[m[1]]) env[m[1]] = m[2];
  }
} catch { /* no .env */ }

const BOOKING = {
  id: 'eval', name: 'वर्मा जी की शादी', status: 'open',
  items: [['kursi', 100], ['table', 10], ['plate', 200], ['gadda', 10], ['gilaas', 50], ['dari', 20]].map(([id, out]) => ({ id, out })),
};
let seq = 0;
const seedAdd = (itemId, qty) => ({ bookingId: 'eval', seq: ++seq, batch: `b${seq}`, ts: 0, type: 'add', itemId, qty, damaged: 0, targetBatch: null, transcript: '', source: 'typed' });
const SEED = [seedAdd('kursi', 50), seedAdd('kursi', 20)];

// A result "gets it" if it saved the right rows, or read them back for a "haan".
const rows = (r) => (r.events.length ? r.events : r.pending?.events || []).filter((e) => e.type === 'add')
  .map((e) => `${e.itemId}:${e.qty}:${e.damaged || 0}`).sort().join(' ');
const adds = (want) => (r) => rows(r) === want.split(' ').sort().join(' ');
const nothingSaved = (r) => r.events.length === 0;
const noise = (r) => r.unclear && nothingSaved(r);
const asksPick = (r) => nothingSaved(r) && ['pick', 'confirm'].includes(r.pending?.ask);
const intent = (i) => (r) => r.intent === i;
const savedType = (t) => (r) => r.events.some((e) => e.type === t);

const CASES = [
  ['bees kursi, nahi nahi baarah', adds('kursi:12:0')],
  ['do gadde kam aaye baaki sab gadde aa gaye', adds('gadda:8:0')],
  ['table sab aa gaye bas chaar baaki hai', adds('table:6:0')],
  ['kursee bis aayi', adds('kursi:20:0')],
  ['dairy bees aa gayi', adds('dari:20:0')],
  ['cursive dus aur', adds('kursi:10:0')],
  ['umm haan toh woh pachaas plate aa gayi bhai', adds('plate:50:0')],
  ['saat gilaas, ek toota hua hai', adds('gilaas:7:1')],
  ['gaddha das', adds('gadda:10:0')],
  ['bhai chai le aao jaldi', noise],
  ['hello hello mic testing', noise],
  ['aur paanch', adds('kursi:5:0')],
  ['nahi woh pichla pandrah tha', savedType('correct')],
  ['kursi kitni reh gayi', (r) => nothingSaved(r) && r.intent === 'status'],
  ['pichli wali galat thi hata do', savedType('undo')],
  ['shamiyana bhi add karo do gaye the', (r) => r.pending?.op === 'item'],
  ['gilaas chalis aaye unme se teen toote', adds('gilaas:40:3')],
  ['tees gadde aa gaye', asksPick],
  ['dhai darjan plate', adds('plate:30:0')],
  ['chairs twenty five and tables five', adds('kursi:25:0 table:5:0')],
  ['टेबल चार और गद्दे छह', adds('table:4:0 gadda:6:0')],
  ['baaki sab aa gaya', (r) => nothingSaved(r) && r.pending?.reason === 'all'],
];

const history = [{ said: 'bees kursi', reply: '20 कुर्सी जोड़े। कुर्सी अब तक 70।' }];
const state = { booking: BOOKING, events: SEED, pending: null, lastReply: history[0].reply };
let rulesOk = 0;
let aiOk = 0;
for (const [say, check] of CASES) {
  const r = step(state, say, 'voice');
  const t0 = Date.now();
  let a;
  let ai;
  await new Promise((ok) => setTimeout(ok, 4500)); // stay under the free-tier rate limit
  try {
    ai = await parseWithGemini(say, BOOKING.items.map((i) => ({ id: i.id, names: [] })), env, 'agent', agentContext(state, history));
    a = stepFromAgent(state, say, ai, 'voice');
  } catch (err) {
    a = { events: [], pending: null, reply: `ERROR ${err.message}`, unclear: true };
  }
  const ms = Date.now() - t0 - 4500;
  const rk = check(r);
  const ak = check(a);
  rulesOk += rk;
  aiOk += ak;
  console.log(`${rk ? 'OK ' : '-- '} ${ak ? 'OK ' : 'XX '} ${String(ms).padStart(5)}ms  ${say}\n          gemini: ${ai ? `${ai.action} ${JSON.stringify(ai.items)}${ai.options?.length ? ` options ${ai.options}` : ''} (${ai.confidence})` : ''} -> ${a.reply}`);
}
console.log(`\nrules only: ${rulesOk}/${CASES.length}   gemini-first: ${aiOk}/${CASES.length}`);
