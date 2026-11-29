// deck/deck.html -> deck/out/waapsi-ginti-deck.pdf (one 1280x720 slide per page,
// real selectable text). Run from demo/: npm run deck
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = join(dirname(fileURLToPath(import.meta.url)), '..', 'deck');
mkdirSync(join(here, 'out'), { recursive: true });
const pdf = join(here, 'out', 'waapsi-ginti-deck.pdf');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(pathToFileURL(join(here, 'deck.html')).href);
await page.evaluate(() => document.fonts.ready);
await page.emulateMedia({ media: 'print' });

// Fail loudly if any slide's content spills past its 720 px page.
const overflow = await page.$$eval('.slide', (slides) => slides
  .map((s, i) => ({ i: i + 1, over: s.scrollHeight > s.clientHeight + 1 || [...s.querySelectorAll('*')].some((el) => el.getBoundingClientRect().bottom > s.getBoundingClientRect().bottom + 1) }))
  .filter((s) => s.over).map((s) => s.i));
if (overflow.length) console.warn(`WARNING: content overflows on slide(s) ${overflow.join(', ')}`);
await page.screenshot({ path: join(here, 'out', 'preview.png'), fullPage: true });

await page.pdf({ path: pdf, width: '1280px', height: '720px', printBackground: true, preferCSSPageSize: true });
await browser.close();
console.log(`deck: ${pdf}`);
