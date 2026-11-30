// End-to-end check of the voice features added on 30 Nov (typed input):
// home-screen voice booking, add item, fix went-out, "baaki sab aa gaya", close + reopen.
// Usage: node features-check.mjs [baseUrl] [--shots dir]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://localhost:3000';
const shotsAt = process.argv.indexOf('--shots');
const shotsDir = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
if (shotsDir) mkdirSync(shotsDir, { recursive: true });
const theme = process.argv.includes('--light') ? 'light' : 'dark';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: theme });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
let failures = 0;
const check = (label, actual, expected) => {
  const ok = actual === expected;
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}: ${JSON.stringify(actual)}${ok ? '' : ` (expected ${JSON.stringify(expected)})`}`);
};
const shot = (n) => shotsDir && page.screenshot({ path: `${shotsDir}/${n}.png` });
const reply = () => page.locator('.reply').innerText();
async function say(text) {
  await page.fill('.typed input', text);
  await page.press('.typed input', 'Enter');
  await page.waitForTimeout(450);
}
const cell = (item, col) => page.locator(`tr[data-item="${item}"] td`).nth(col).innerText();

await page.goto(base);
await page.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase('waapsi-ginti'); q.onsuccess = q.onerror = q.onblocked = r; }));
await page.goto(base);
await page.waitForSelector('.card');

// Home: voice booking
await say('sau kursi das table');
check('home asks name', await reply(), 'बुकिंग का नाम क्या है?');
await say('Verma ji ki shaadi');
check('home readback', await reply(), 'Verma ji ki shaadi: 100 कुर्सी, 10 टेबल। बना दूँ?');
await shot('10-voice-booking');
await page.locator('.questions .yes').click();
await page.waitForSelector('.grid');
check('new booking opened', (await page.locator('.top h1').innerText()).trim(), 'Verma ji ki shaadi');

// Add an item
await say('dari bhi add karo, 20 gayi thi');
check('add item asks', await reply(), 'दरी, 20 गई थीं। बुकिंग में जोड़ूँ?');
await page.locator('.questions .yes').click();
await page.waitForTimeout(400);
check('dari row gaya', await cell('dari', 0), '20');

// Fix went-out
await say('kursi 120 gayi thi');
await page.locator('.questions .yes').click();
await page.waitForTimeout(400);
check('kursi gaya 120', await cell('kursi', 0), '120');

// Count, then finish
await say('sau kursi');
await say('baaki sab aa gaya');
check('all-back asks', (await reply()).includes('सब आ गया? जोड़ूँ?'), true);
await shot('11-all-back');
await page.locator('.questions .yes').click();
await page.waitForTimeout(400);
check('kursi complete', await cell('kursi', 1), '120');
check('dari complete', await cell('dari', 1), '20');

// One-item status + repeat
await say('kursi kitni baaki');
check('status one', await reply(), 'कुर्सी: 120 में से 120 आई, पूरी आ गई।');
await say('phir se bolo');
check('repeat', await reply(), 'कुर्सी: 120 में से 120 आई, पूरी आ गई।');

// Close + reopen
await say('booking band karo');
check('closed (nothing missing)', await reply(), 'बुकिंग बंद। समरी भेज सकते हो।');
await page.locator('.closed-actions .secondary').click();
await page.waitForTimeout(300);
check('reopen asks', await reply(), 'बुकिंग फिर से खोलूँ?');
await page.locator('.questions .yes').click();
await page.waitForTimeout(400);
check('reopened', await reply(), 'बुकिंग फिर खुल गई। गिनती चालू।');
check('mic back', await page.locator('.mic').count(), 1);

check('no page errors', errors.join(' | '), '');
await browser.close();
console.log(failures ? `\n${failures} FAILED` : '\nALL OK');
process.exit(failures ? 1 : 0);
