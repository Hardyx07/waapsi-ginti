// Theme: Auto (follows the phone) / Light / Dark, remembered on this phone.
// <html data-theme="light|dark"> is always the theme in use; tokens.css maps
// it to colours. index.html applies it before the app loads (no flash).
const KEY = 'wg-theme';
const ORDER = ['auto', 'light', 'dark'];
const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
const listeners = new Set();

export const getPreference = () => {
  try { return ORDER.includes(localStorage.getItem(KEY)) ? localStorage.getItem(KEY) : 'auto'; } catch { return 'auto'; }
};
export const resolve = (pref) => (pref === 'auto' ? (media?.matches ? 'light' : 'dark') : pref);

export function applyTheme(pref = getPreference()) {
  const theme = resolve(pref);
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.themePref = pref;
  root.style.colorScheme = theme;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'light' ? '#fbf7ef' : '#0b0b0d');
  listeners.forEach((fn) => fn(pref, theme));
  return theme;
}

export function setPreference(pref) {
  try { localStorage.setItem(KEY, pref); } catch { /* private mode: still applies for this visit */ }
  return applyTheme(pref);
}

export const nextPreference = (pref) => ORDER[(ORDER.indexOf(pref) + 1) % ORDER.length];

export function onThemeChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Auto follows the phone switching light/dark (e.g. at sunset).
media?.addEventListener?.('change', () => { if (getPreference() === 'auto') applyTheme('auto'); });
