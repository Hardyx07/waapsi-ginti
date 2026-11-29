// Voice path check: Chromium with a fake microphone that plays a WAV file.
// Usage: node voice-check.mjs <baseUrl> <file.wav> [holdMs]
import { chromium } from 'playwright';

const [base = 'http://localhost:3000', wav, hold = '3500'] = process.argv.slice(2);
if (!wav) { console.error('usage: node voice-check.mjs <baseUrl> <file.wav> [holdMs]'); process.exit(2); }

const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`],
});
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(base);
await page.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase('waapsi-ginti'); q.onsuccess = q.onerror = q.onblocked = r; }));
await page.goto(`${base}/b/sharma-ji`);
await page.waitForSelector('.mic');
console.log('status bar:', (await page.locator('.statusbar').innerText()).replace(/\s+/g, ' '));

const box = await page.locator('.mic').boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.waitForTimeout(Number(hold));
await page.mouse.up();
await page.waitForFunction(() => document.querySelector('.last'), null, { timeout: 20000 }).catch(() => {});
await page.waitForTimeout(500);

console.log('last entry:', (await page.locator('.last').innerText().catch(() => '(none)')).replace(/\s+/g, ' '));
console.log('reply:', await page.locator('.reply').innerText());
for (const id of ['kursi', 'table']) {
  console.log(id, 'aaya =', await page.locator(`tr[data-item="${id}"] td`).nth(1).innerText());
}
console.log('page errors:', errors.length ? errors : 'none');
await browser.close();
