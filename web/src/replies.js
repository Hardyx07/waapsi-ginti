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
  // changes to the booking itself
  itemAsk: (hi, n) => `${hi}, ${n} गई थीं। बुकिंग में जोड़ूँ?`,
  askItemOut: (hi) => `${hi} कितनी गई थीं?`,
  itemAdded: (hi, n) => `${hi} जोड़ दी। ${n} गई थीं।`,
  itemExists: (hi) => `${hi} पहले से बुकिंग में है।`,
  itemRemoved: (row) => `${row.hi || name(row.itemId)} बुकिंग से हटा दी।`,
  notInBookingAdd: (hi) => `${hi} इस बुकिंग में नहीं है। जोड़ना हो तो बोलो: "${hi} भी ऐड करो"।`,
  outAsk: (itemId, old, n, aaya) => `${name(itemId)} ${old} की जगह ${n} गई थीं?${n < aaya ? ` पर ${aaya} पहले ही आ चुकी हैं।` : ''} सही है?`,
  outSet: (itemId, n, sums) => `बदल दिया। ${name(itemId)} ${n} गई थीं, ${Math.max(0, sums[itemId].baaki)} बाकी।`,
  outSame: (itemId, n) => `${name(itemId)} पहले से ${n} ही लिखी हैं।`,
  outReverted: (itemId, sums) => `पिछली एंट्री हटा दी। ${name(itemId)} ${sums[itemId].gaya} गई थीं।`,
  allBackAsk: (rows) => `${listRows(rows)} — सब आ गया? जोड़ूँ?`,
  nothingLeft: (itemId) => (itemId ? `${name(itemId)} में कुछ बाकी नहीं है।` : 'कुछ बाकी नहीं है, सब पूरा है।'),
  statusOne: (itemId, sums) => {
    const { gaya, aaya, toota, baaki } = sums[itemId];
    const broken = toota > 0 ? `, ${toota} टूटी` : '';
    const left = baaki > 0 ? `, ${baaki} बाकी` : baaki < 0 ? `, ${-baaki} ज़्यादा` : ', पूरी आ गई';
    return `${name(itemId)}: ${gaya} में से ${aaya} आई${broken}${left}।`;
  },
  reopenAsk: () => 'बुकिंग फिर से खोलूँ?',
  reopened: () => 'बुकिंग फिर खुल गई। गिनती चालू।',
  alreadyOpen: () => 'बुकिंग पहले से खुली है।',
  staysClosed: () => 'ठीक है, बुकिंग बंद ही है।',
  newBookingHome: () => 'नई बुकिंग होम स्क्रीन से बनाओ। पीछे जाकर माइक दबाओ।',
  offline: () => 'नेट नहीं है, एंट्री सेव है, बाद में जुड़ेगी।',
};
