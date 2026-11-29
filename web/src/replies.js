// Fixed Devanagari reply templates. Every number passed in comes from tally.js
// or from the entry that was just validated.
import { catalogItem } from './parser/items.js';

export const name = (itemId) => catalogItem(itemId)?.hi || itemId;

const listRows = (rows) => rows
  .map((r) => `${r.qty} ${name(r.itemId)}${r.damaged ? `, ${r.damaged} टूटी` : ''}`)
  .join(', ');

export const replies = {
  open: (booking) => `${booking.name} की बुकिंग। गिनती शुरू करो।`,
  add: (rows, sums) => {
    if (rows.length > 1) return `${listRows(rows)} जोड़े।`;
    const [{ itemId, qty, damaged }] = rows;
    const broken = damaged ? `, ${damaged} टूटी` : '';
    return `${qty} ${name(itemId)} जोड़े${broken}। ${name(itemId)} अब तक ${sums[itemId].aaya}।`;
  },
  correct: (row, sums) => {
    const broken = row.damagedChanged ? `, ${row.damaged} टूटी` : '';
    return `बदल दिया। ${row.qty} ${name(row.itemId)}${broken}। अब तक ${sums[row.itemId].aaya}।`;
  },
  undo: (rows, sums) => {
    const now = rows.map((r) => `${name(r.itemId)} अब तक ${sums[r.itemId].aaya}`).join(', ');
    return `पिछली एंट्री हटा दी। ${now}।`;
  },
  nothingToUndo: () => 'हटाने के लिए कोई एंट्री नहीं है।',
  nothingToCorrect: () => 'बदलने के लिए कोई एंट्री नहीं मिली।',
  status: (booking, sums) => {
    const open = booking.items.filter((i) => sums[i.id].baaki > 0 || sums[i.id].toota > 0);
    if (!open.length) return 'सब पूरा आ गया।';
    const lines = open.map(({ id }) => {
      const { gaya, aaya, toota, baaki } = sums[id];
      const broken = toota > 0 ? `, ${toota} टूटी` : '';
      const left = baaki > 0 ? `, ${baaki} बाकी` : '';
      return `${name(id)}: ${gaya} में से ${aaya} आई${broken}${left}।`;
    });
    if (open.length < booking.items.length) lines.push('बाकी सब पूरा।');
    return lines.join(' ');
  },
  closeAsk: (n) => `अभी ${n} चीज़ें बाकी हैं। फिर भी बंद करें?`,
  closed: () => 'बुकिंग बंद। समरी भेज सकते हो।',
  isClosed: () => 'यह बुकिंग बंद है।',
  noise: () => 'आवाज़ साफ़ नहीं आई, दोबारा बोलिए।',
  askQty: (itemId) => `कितनी ${name(itemId)}?`,
  pick: (itemId, [a, b]) => `${a} या ${b} ${name(itemId)}?`,
  askItem: (word) => `${word} इस बुकिंग में नहीं है। कौन सी चीज़?`,
  whichItem: () => 'किस चीज़ की गिनती बदलूँ?',
  tooManyBroken: () => 'टूटी हुई, गिनती से ज़्यादा हैं। दोबारा बोलिए।',
  over: (itemId, gaya, now) => `${name(itemId)} ${gaya} ही गई थीं, ${now} हो जाएँगी। सही है?`,
  confirm: (rows) => `${listRows(rows)}। सही है?`,
  cancel: () => 'ठीक है, नहीं जोड़ा।',
  keepOpen: () => 'ठीक है, बुकिंग चालू है।',
  notChanged: () => 'ठीक है, नहीं बदला।',
  offline: () => 'नेट नहीं है, एंट्री सेव है, बाद में जुड़ेगी।',
};
