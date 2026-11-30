// Screenshots of home + pack-up mid-count in one theme (for design review).
//   node ui-shots.mjs <baseUrl> <outDir> [light|dark]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const [base = 'http://localhost:3000', dir = 'out/ui', theme = 'dark'] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: theme });
await page.addInitScript((t) => localStorage.setItem('wg-theme', t), theme);
await page.goto(base);
await page.waitForSelector('.card');
await page.screenshot({ path: `${dir}/1-home.png` });
await page.locator('.card').first().click();
await page.waitForSelector('.grid');
const say = async (t) => { await page.fill('.typed input', t); await page.press('.typed input', 'Enter'); await page.waitForTimeout(500); };
await say('bees kursiyan aur, unmein se ek tooti hai');
await say('das table aur pachaas plate');
await say('aath gadde');
await page.screenshot({ path: `${dir}/2-packup.png` });
await page.screenshot({ path: `${dir}/3-packup-full.png`, fullPage: true });
await browser.close();
console.log('saved', dir);
