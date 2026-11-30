// Voice debug log. Every step from press to reply prints one line in the
// browser console (F12 -> Console), prefixed [voice].
const STYLE = 'color:#F2A623;font-weight:bold';

export function vlog(step, details = {}) {
  console.log(`%c[voice] ${step}`, STYLE, details);
}
