// Plain-text summary for WhatsApp. Numbers come from tally.js only.
import { bookingItems, summaryCounts, totals } from './tally.js';
import { name } from './replies.js';

export const formatDate = (ts) => new Date(ts).toLocaleDateString('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric',
});

export function summaryText(booking, events) {
  const sums = totals(booking, events);
  const { missing, damaged, extra } = summaryCounts(booking, events);
  const lines = [`*${booking.name}*`, `${formatDate(booking.createdAt)} · वापसी गिनती`, ''];
  for (const { id } of bookingItems(booking, events)) {
    const { gaya, aaya, toota, baaki } = sums[id];
    let line = `${name(id)}: गया ${gaya}, आया ${aaya}`;
    if (toota) line += `, टूटा ${toota}`;
    if (baaki > 0) line += `, *बाकी ${baaki}*`;
    else if (baaki < 0) line += `, ${-baaki} ज़्यादा`;
    else line += ' ✔';
    lines.push(line);
  }
  lines.push('');
  lines.push(missing ? `कुल बाकी: ${missing}` : 'सब सामान वापस आ गया।');
  if (damaged) lines.push(`कुल टूटा: ${damaged}`);
  if (extra) lines.push(`ज़्यादा आया: ${extra}`);
  lines.push('', '— Waapsi Ginti');
  return lines.join('\n');
}

export const whatsappUrl = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
