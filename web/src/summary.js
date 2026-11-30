// Plain-text summary for WhatsApp. Numbers come from tally.js only.
import { bookingItems, summaryCounts, totals } from './tally.js';
import { name } from './replies.js';

export const formatDate = (ts) => new Date(ts).toLocaleDateString('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric',
});

export const formatDateTime = (ts) => new Date(ts).toLocaleString('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

// Stable receipt number: REC-YYYYMMDD-XXXX (XXXX from the booking id).
export function refNo(booking) {
  const d = new Date(booking.createdAt || 0);
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  let h = 0;
  for (const ch of String(booking.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `REC-${ymd}-${h.toString(36).toUpperCase().slice(-4).padStart(4, '0')}`;
}

export function summaryText(booking, events) {
  const sums = totals(booking, events);
  const { missing, damaged, extra } = summaryCounts(booking, events);
  const lines = [`*वापसी गिनती रसीद* · ${refNo(booking)}`, `*${booking.name}*`, formatDateTime(booking.closedAt || Date.now())];
  if (booking.vehicle) lines.push(`गाड़ी: ${booking.vehicle}`);
  if (booking.supervisor) lines.push(`सुपरवाइज़र: ${booking.supervisor}`);
  lines.push('');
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
