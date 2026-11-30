// Records the draft demo video (portrait, burned-in captions, no audio),
// clean screenshots for the deck, and narration.md with real timestamps.
//
//   node record.mjs [appUrl] [noKeyUrl]
//     appUrl   running app, ideally with keys (default http://localhost:3000)
//     noKeyUrl the same app started with NO keys, for the "key not set" shot
//              (default http://localhost:3300; skipped if not reachable)
//
// Output: out/waapsi-ginti-draft.mp4, out/narration.md, out/shots/*.png
// The app code is not touched: captions are injected into the page from here.
import { chromium } from 'playwright';
import ffmpegPath from 'ffmpeg-static';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const APP = process.argv[2] || 'http://localhost:3000';
const NOKEY = process.argv[3] || 'http://localhost:3300';
const OUT = join(here, 'out');
const RAW = join(OUT, 'raw');
const SHOTS = join(OUT, 'shots');
rmSync(RAW, { recursive: true, force: true });
mkdirSync(SHOTS, { recursive: true });

const VIEW = { width: 390, height: 844 };
mkdirSync(RAW, { recursive: true });

const browser = await chromium.launch();
// Recorded in the dark (night) theme; light-theme shots come from features-check.mjs --light.
const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2, locale: 'hi-IN', colorScheme: 'dark' });
const page = await context.newPage();
const now = () => Date.now() / 1000;
const wait = (s) => page.waitForTimeout(s * 1000);

// Playwright's own video ignores deviceScaleFactor (390 px wide frames), so we
// use Chrome's screencast directly: frames at device pixels (780x1688), each
// with its real timestamp, written straight to disk.
const frames = [];
const cdp = await context.newCDPSession(page);
cdp.on('Page.screencastFrame', async ({ data, sessionId }) => {
  const file = join(RAW, `f${String(frames.length).padStart(6, '0')}.jpg`);
  writeFileSync(file, Buffer.from(data, 'base64'));
  frames.push({ file, t: now() });
  try { await cdp.send('Page.screencastFrameAck', { sessionId }); } catch { /* closing */ }
});
const startCast = () => cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 })
  .catch(() => {}); // already running is fine

// Cards are set as page content (same tab, same origin) so the screencast never
// has to follow a navigation to a file:// URL.
const cardCss = readFileSync(join(here, 'cards', 'card.css'), 'utf8');
async function showCard(name) {
  const html = readFileSync(join(here, 'cards', `${name}.html`), 'utf8')
    .replace('<link rel="stylesheet" href="card.css">', `<style>${cardCss}</style>`);
  await page.setContent(html);
}

// ---- captions (demo-only overlay) ----
const CAPTION_CSS = `
  #demo-cap { position: fixed; z-index: 99999; left: 0; right: 0; top: 0; min-height: 112px; box-sizing: border-box;
    padding: 14px 18px 12px; background: rgba(0,0,0,.92); border-bottom: 3px solid #F2A623;
    font-family: "Segoe UI", "Nirmala UI", system-ui, sans-serif; color: #fff; transition: opacity .25s; }
  #demo-cap .said { font-size: 21px; font-weight: 700; line-height: 1.25; }
  #demo-cap .said::before { content: "🎙 "; }
  #demo-cap .said.plain::before { content: ""; }
  #demo-cap .mean { font-size: 16px; color: #F2A623; margin-top: 5px; line-height: 1.3; }
  #root { padding-top: 112px; }
  .top { top: 112px !important; }
`;
async function caption(said, mean = '', { plain = false } = {}) {
  await page.evaluate(({ said, mean, plain, css }) => {
    if (!document.getElementById('demo-cap-style')) {
      const s = document.createElement('style');
      s.id = 'demo-cap-style';
      s.textContent = css;
      document.head.appendChild(s);
    }
    let el = document.getElementById('demo-cap');
    if (!el) {
      el = document.createElement('div');
      el.id = 'demo-cap';
      document.body.appendChild(el);
    }
    el.innerHTML = `<div class="said${plain ? ' plain' : ''}"></div><div class="mean"></div>`;
    el.querySelector('.said').textContent = said;
    el.querySelector('.mean').textContent = mean;
  }, { said, mean, plain, css: CAPTION_CSS });
}
// Clean screenshot for the deck: captions hidden for the moment of the shot.
async function shot(name) {
  await page.evaluate(() => {
    const s = document.getElementById('demo-cap-style'); if (s) s.disabled = true;
    const c = document.getElementById('demo-cap'); if (c) c.style.display = 'none';
  });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
  await page.evaluate(() => {
    const s = document.getElementById('demo-cap-style'); if (s) s.disabled = false;
    const c = document.getElementById('demo-cap'); if (c) c.style.display = '';
  });
}

async function say(text, meaning, hold = 3.2) {
  await caption(`“${text}”`, meaning);
  await wait(0.9);
  await page.locator('.typed input').pressSequentially(text, { delay: 28 });
  await page.press('.typed input', 'Enter');
  await page.waitForFunction(() => !document.querySelector('.reply.thinking'), null, { timeout: 15000 });
  await wait(hold);
}

const segments = [];
const mark = (id, vo) => segments.push({ id, start: now(), vo });

// ---- pre-roll (trimmed away): fresh storage + earlier loads of the night ----
await page.goto(APP);
await page.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase('waapsi-ginti'); q.onsuccess = q.onerror = q.onblocked = r; }));
await page.goto(APP);
await page.waitForSelector('.card');
await page.evaluate(() => new Promise((resolve, reject) => {
  const req = indexedDB.open('waapsi-ginti');
  req.onerror = reject;
  req.onsuccess = () => {
    const db = req.result;
    const tx = db.transaction('events', 'readwrite');
    const loads = [['kursi', 58, 'atthavan kursi'], ['plate', 150, 'dedh sau plate'], ['gilaas', 20, 'bees gilaas'], ['gadda', 8, 'aath gadde']];
    loads.forEach(([itemId, qty, transcript], i) => tx.objectStore('events').add({
      bookingId: 'sharma-ji', seq: i + 1, batch: `p${i + 1}`, ts: Date.now() - (3600 - i * 600) * 1000, type: 'add',
      itemId, qty, damaged: 0, targetBatch: null, transcript, source: 'voice',
    }));
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = reject;
  };
}));

// ---- the film ----
const trimFrom = now();
await startCast();
await page.goto(`${APP}/blank-for-cards`);
await showCard('problem');
mark('problem', "After every wedding, tent-house crews load hundreds of rented items back onto the truck, late at night. The count lives in someone's head. Missing chairs show up only at the godown — and that means another trip, a loss, or an argument.");
await wait(14);

await showCard('title');
mark('title', 'Waapsi Ginti is a voice tally. The supervisor holds one button and speaks, in Hindi, while his hands are busy.');
await wait(9);

await page.goto(APP);
await page.waitForSelector('.card');
mark('open', "He opens tonight's booking. Everything that went out is listed.");
await caption("Tonight's booking", 'शर्मा जी की शादी — Sharma ji ki shaadi', { plain: true });
await wait(3.2);
await page.locator('.card').first().click();
await page.waitForSelector('.grid');
await caption('Booking opened', 'App: "शर्मा जी की शादी की बुकिंग। गिनती शुरू करो।" — start counting', { plain: true });
await wait(5.5);

mark('additem', "Forgot something on the list? Just say it. Dari bhi add karo — carpets too, twenty went out — and after a haan it's on the list.");
await say('dari bhi add karo, 20 gayi thi', 'Add carpets too — 20 went out', 2.4);
await caption('“haan”', 'Yes — add it to the booking');
await page.locator('.questions .yes').click();
await wait(3);

mark('add', 'Twenty chairs, one broken. The app logs it and says it back, so he never needs to read the screen.');
await say('bees kursiyan aur, unmein se ek tooti hai', '20 more chairs — one of them is broken', 6.2);

mark('multi', 'Several items in one sentence.');
await say('das table aur pachaas plate', '10 tables and 50 plates', 3.6);

mark('dhai', 'It understands how people actually count — dhai darjan is thirty glasses.');
await say('dhai darjan gilaas', '"two and a half dozen" glasses = 30', 3.6);
await shot('02-packup-mid-count');

mark('correct', 'Misheard or miscounted? Just say nahi, and correct it.');
await say('nahi, pichhla atthara tha', 'No — the last one was 18', 5);

mark('ask', "If something's missing or unclear, it asks instead of guessing.");
await say('kursi', 'Chairs… (no number said)', 2.6);
await say('pandrah', '15', 3);
await say('das shamiyana', '10 tent poles — not in this booking', 2.2);
await shot('03-question-buttons');
await wait(1.2);
await caption('Taps “छोड़ो” (skip)', 'Unknown items are never guessed', { plain: true });
await page.locator('.questions button', { hasText: 'छोड़ो' }).click();
await wait(2);
await say('paanch kursi, baarah gilaas aur bees dari', '5 chairs, 12 glasses and 20 carpets — the last load', 3);

mark('status', "Before the truck leaves, he asks what's left. Two chairs and two mattresses are still at the venue — while there's still time to look.");
await say('kya reh gaya?', "What's left?", 9);
await shot('04-status-red');

mark('close', 'He closes the booking and the owner gets the summary on WhatsApp.');
await say('booking band karo', 'Close the booking', 2.6);
await caption('“haan”', 'Yes — close it anyway');
await page.locator('.questions .yes').click();
await wait(2.4);
await page.locator('.dock .primary').click();
await page.waitForSelector('.summary');
await caption('Summary for the owner', 'One tap: “WhatsApp पर भेजो” — send on WhatsApp', { plain: true });
await wait(2.5);
await page.evaluate(() => document.querySelector('.content').scrollTo?.(0, 400) || window.scrollTo(0, 400));
await wait(2.5);
await shot('05-summary');

mark('tests', 'Totals are calculated by code, never by AI, and the app runs even with no API keys.');
await page.goto(`${APP}/test`);
await page.waitForSelector('[data-testid=test-total]');
await caption('/test — every test case, in the browser', 'Totals come from code, never from AI', { plain: true });
await wait(3.2);
await shot('06-test-page');
let nokeyShown = false;
try {
  const res = await page.request.get(`${NOKEY}/api/config`, { timeout: 2000 });
  nokeyShown = res.ok();
} catch { /* no second server running */ }
if (nokeyShown) {
  await page.goto(NOKEY);
  await page.waitForSelector('.card');
  await startCast(); // new origin: make sure frames keep coming
  await caption('Started with no API keys', 'Status bar: “AI: key not set” — still works (browser speech + rules + typing)', { plain: true });
  await wait(4);
  await shot('07-no-keys');
}

await page.goto(`${APP}/blank-for-cards`);
await showCard('closing');
mark('closing', "Built for India's tent-house crews. Built by voice.");
await wait(8);
const end = now();

await cdp.send('Page.stopScreencast').catch(() => {});
await context.close();
await browser.close();

// Bookings screen screenshot, clean (separate quick context, no video).
{
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: VIEW, deviceScaleFactor: 2, colorScheme: 'dark' });
  await p.goto(APP);
  await p.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase('waapsi-ginti'); q.onsuccess = q.onerror = q.onblocked = r; }));
  await p.goto(APP);
  await p.waitForSelector('.card');
  await p.screenshot({ path: join(SHOTS, '01-bookings.png') });
  await b.close();
}

// ---- encode: frames with real durations -> 720x1280 portrait H.264 ----
const kept = frames.filter((f) => f.t >= trimFrom - 0.05);
const slash = (p) => p.split('\\').join('/');
const list = kept.map((f, i) => {
  const next = kept[i + 1]?.t ?? end;
  return `file '${slash(f.file)}'\nduration ${Math.max(0.001, next - f.t).toFixed(4)}`;
});
list.push(`file '${slash(kept.at(-1).file)}'`); // concat demuxer needs the last file twice
writeFileSync(join(RAW, 'frames.txt'), list.join('\n'));
const mp4 = join(OUT, 'waapsi-ginti-draft.mp4');
execFileSync(ffmpegPath, [
  '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(RAW, 'frames.txt'),
  '-vf', 'scale=-2:1280:flags=lanczos,pad=720:1280:(ow-iw)/2:0:color=0x0b0b0d,fps=30,format=yuv420p',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-movflags', '+faststart', '-an', mp4,
]);
console.log(`${kept.length} frames`);
rmSync(RAW, { recursive: true, force: true });

// ---- narration.md with the real timestamps ----
const ts = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const rows = segments.map((seg, i) => {
  const a = seg.start - trimFrom;
  const b = (segments[i + 1]?.start ?? end) - trimFrom;
  return { ...seg, a, b };
});
const md = [
  '# Waapsi Ginti — narration (English voiceover)',
  '',
  `Draft video: \`demo/out/waapsi-ginti-draft.mp4\` — ${ts(end - trimFrom)} long, 720x1280, no audio.`,
  'Read each line so it starts at the timestamp shown. Hindi stays on screen as captions.',
  'Re-record the video with `cd demo && node record.mjs`; this file is rewritten with the new timings.',
  '',
  '| Time | Voiceover |',
  '|---|---|',
  ...rows.map((r) => `| ${ts(r.a)}–${ts(r.b)} | ${r.vo} |`),
  '',
  'Suggested swaps (see MORNING.md): put a real-phone clip over the "add"/"multi" lines,',
  'and a Wispr Flow dictation clip next to the /test segment.',
  '',
].join('\n');
writeFileSync(join(OUT, 'narration.md'), md);
console.log(md);
console.log(`video: ${mp4}`);
