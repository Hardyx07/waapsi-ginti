// गया / आया / टूटा / बाकी per item. A changed row flashes; after a status
// check, rows with something missing turn red.
import { Bilingual } from './common.jsx';

export default function Grid({ booking, sums, flash, showMissing }) {
  return (
    <table className="grid">
      <thead>
        <tr>
          <th scope="col"><span className="sr">Item</span></th>
          <th scope="col"><Bilingual hi="गया" en="Out" /></th>
          <th scope="col"><Bilingual hi="आया" en="Back" /></th>
          <th scope="col"><Bilingual hi="टूटा" en="Broken" /></th>
          <th scope="col"><Bilingual hi="बाकी" en="Left" /></th>
        </tr>
      </thead>
      <tbody>
        {booking.items.map((item) => {
          const t = sums[item.id];
          const done = t.baaki <= 0;
          const cls = [flash[item.id] ? `flash${flash[item.id] % 2}` : '', done ? 'done' : '', showMissing && t.baaki > 0 ? 'missing' : '']
            .filter(Boolean).join(' ');
          return (
            <tr key={item.id} className={cls} data-item={item.id}>
              <th scope="row"><Bilingual hi={item.hi} en={item.en} /></th>
              <td>{t.gaya}</td>
              <td className="aaya">{t.aaya}</td>
              <td className={t.toota ? 'toota has' : 'toota'}>{t.toota}</td>
              <td className="baaki">{t.baaki < 0 ? <span className="extra">+{-t.baaki} ज़्यादा</span> : t.baaki === 0 ? '✓' : t.baaki}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
