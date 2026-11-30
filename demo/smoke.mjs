// End-to-end check of the demo flow with typed input, mobile viewport.
// Usage: node smoke.mjs [baseUrl] [--shots dir]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://localhost:3000';
const shotsAt = process.argv.indexOf('--shots');
const shotsDir = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'hi-IN' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

let failures = 0;
const check = (label, actual, expected) => {
  const ok = actual === expected;
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}: ${JSON.stringify(actual)}${ok ? '' : ` (expected ${JSON.stringify(expected)})`}`);
};
const shot = (name) => shotsDir && page.screenshot({ path: `${shotsDir}/${name}.png` });

const cell = (item, col) => page.locator(`tr[data-item="${item}"] td`).nth(col).innerText();
const reply = () => page.locator('.reply').innerText();
async function say(text) {
  await page.fill('.typed input', text);
  await page.press('.typed input', 'Enter');
  await page.waitForTimeout(400);
}

await page.goto(base);
await page.evaluate(async () => {
  localStorage.clear();
  await new Promise((resolve) => { const r = indexedDB.deleteDatabase('waapsi-ginti'); r.onsuccess = r.onerror = r.onblocked = resolve; });
});
await page.goto(base);
await page.waitForSelector('.card');
check('seed booking listed', await page.locator('.card').first().innerText().then((t) => t.includes('शर्मा जी की शादी')), true);
await shot('01-bookings');

await page.locator('.card').first().click();
await page.waitForSelector('.grid');
check('open reply', await reply(), 'शर्मा जी की शादी की बुकिंग। गिनती शुरू करो।');

await say('58 kursi');
await say('bees kursiyan aur, unmein se ek tooti hai');
check('A1 reply', await reply(), '20 कुर्सी जोड़े, 1 टूटी। कुर्सी अब तक 78।');
check('kursi aaya 78', await cell('kursi', 1), '78');
check('kursi toota 1', await cell('kursi', 2), '1');

await say('das table aur pachaas plate');
check('B reply', await reply(), '10 टेबल, 50 प्लेट जोड़े।');
await say('dhai darjan gilaas');
check('gilaas 30', await cell('gilaas', 1), '30');
await say('nahi, pichhla atthara tha');
check('correct gilaas reply', await reply(), 'बदल दिया। 18 गिलास। अब तक 18।');
await shot('02-packup-mid-count');

await say('kursi');
check('ask qty', await reply(), 'कितनी कुर्सी?');
check('qty buttons shown', await page.locator('.questions button').count() > 0, true);
await say('pandrah');
check('kursi 93', await cell('kursi', 1), '93');
await say('das shamiyana');
check('ask item', await reply(), 'shamiyana इस बुकिंग में नहीं है। कौन सी चीज़?');
check('item buttons (5 items + add + skip)', await page.locator('.questions button').count(), 7);
await shot('03-question-buttons');
await page.locator('.questions button', { hasText: 'छोड़ो' }).click();
await page.waitForTimeout(300);
check('cancel reply', await reply(), 'ठीक है, नहीं जोड़ा।');

await say('pichhla hatao');
check('undo kursi back to 78', await cell('kursi', 1), '78');
check('struck entry', await page.locator('.history li.undone').count(), 1);

await say('kya reh gaya');
check('missing rows red (kursi, plate, gadda, gilaas)', await page.locator('tr.missing').count(), 4);
await shot('04-status-red');

await say('booking band karo');
check('close asks', (await reply()).startsWith('अभी '), true);
check('yes/no buttons', await page.locator('.questions.yesno button').count(), 2);
await page.locator('.questions .yes').click();
await page.waitForTimeout(400);
check('closed reply', await reply(), 'बुकिंग बंद। समरी भेज सकते हो।');
await page.locator('.dock .primary').click();
await page.waitForSelector('.summary');
const href = await page.locator('a.wa-solid').getAttribute('href');
check('whatsapp link', href.startsWith('https://wa.me/?text='), true);
check('summary signs off', decodeURIComponent(href).includes('— Waapsi Ginti'), true);
await shot('05-summary');

await page.goto(`${base}/test`);
await page.waitForSelector('[data-testid=test-total]');
const total = await page.locator('[data-testid=test-total]').innerText();
check('/test all passing', total.includes('सब पास'), true);
await shot('06-test-page');

const config = await (await page.request.get(`${base}/api/config`)).json();
console.log('config', JSON.stringify(config));
check('no page errors', errors.join(' | '), '');

await browser.close();
console.log(failures ? `\n${failures} FAILED` : '\nALL OK');
process.exit(failures ? 1 : 0);
