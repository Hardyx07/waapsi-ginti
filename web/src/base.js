// Where the app is served from: "/" (Docker, Render) or "/waapsi-ginti/" (GitHub Pages).
// Routes inside the app are always written as "/b/123"; these helpers add/remove the base.
export const BASE = import.meta.env.BASE_URL || '/';
const prefix = BASE.replace(/\/$/, '');

export const withBase = (path) => `${prefix}${path}`;
export const stripBase = (path) => (prefix && path.startsWith(prefix) ? path.slice(prefix.length) || '/' : path);
