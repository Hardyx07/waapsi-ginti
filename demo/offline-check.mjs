// Offline queue check: record while offline, come back online, entry is applied.
// Usage: node offline-check.mjs <baseUrl> <file.wav>   (needs a server STT key)
import { chromium } from 'playwright';

const [base = 'http://localhost:3000', wav] = process.argv.slice(2);
const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`],
});
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
const page = await context.newPage();
await page.goto(base);
await page.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase('waapsi-ginti'); q.onsuccess = q.onerror = q.onblocked = r; }));
await page.goto(`${base}/b/sharma-ji`);
await page.waitForSelector('.mic');

await context.setOffline(true);
const box = await page.locator('.mic').boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.waitForTimeout(2600);
await page.mouse.up();
await page.waitForSelector('.statusbar .queued', { timeout: 10000 });
console.log('offline reply:', await page.locator('.reply').innerText());
console.log('badge:', await page.locator('.statusbar .queued').innerText());
if (process.argv[4]) await page.screenshot({ path: process.argv[4] });

await context.setOffline(false);
await page.waitForSelector('.statusbar .queued', { state: 'detached', timeout: 20000 });
await page.waitForTimeout(800);
console.log('after online, reply:', await page.locator('.reply').innerText());
console.log('kursi', await page.locator('tr[data-item=kursi] td').nth(1).innerText(), 'table', await page.locator('tr[data-item=table] td').nth(1).innerText());
await browser.close();
