// WCAG contrast of every text/background token pair, in both themes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/tokens.css', import.meta.url), 'utf8');

function tokens(selector) {
  const block = css.split(selector)[1].split('}')[0];
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
}
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// [foreground, background, minimum]
const PAIRS = [
  ['text', 'bg', 7], ['text', 'surface', 7], ['text', 'surface-2', 7],
  ['text-muted', 'bg', 4.5], ['text-muted', 'surface', 4.5], ['text-muted', 'surface-2', 4.5],
  ['on-accent', 'accent', 7], ['accent-text', 'surface', 4.5], ['accent-text', 'bg', 4.5], ['accent-text', 'accent-soft', 4.5],
  ['danger', 'danger-bg', 4.5], ['danger', 'surface', 4.5], ['success', 'success-bg', 4.5], ['success', 'surface', 4.5],
  ['text', 'danger-bg', 7], ['on-whatsapp', 'whatsapp', 4.5],
  ['border', 'surface', 3], ['border', 'bg', 3], ['focus', 'bg', 3], ['focus', 'surface', 3],
];

for (const theme of ['dark', 'light']) {
  test(`contrast: ${theme} theme`, () => {
    const t = tokens(`[data-theme='${theme}'] {`);
    const low = PAIRS
      .map(([fg, bg, min]) => ({ pair: `${fg} on ${bg}`, ratio: +ratio(t[fg], t[bg]).toFixed(2), min }))
      .filter((p) => p.ratio < p.min);
    assert.deepEqual(low, []);
  });
}
