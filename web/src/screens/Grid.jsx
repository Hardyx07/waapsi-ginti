// गया / आया / टूटा / बाकी per item. A changed row flashes and its numbers pop;
// after a status check, rows with something missing turn red with a thick
// edge and a "बाकी" label (never colour alone).
import { Bilingual } from './common.jsx';
import Icon from './icons.jsx';

// key = value: React remounts the span when the number changes, which replays the pop.
const Num = ({ value }) => <span key={value} className="num">{value}</span>;

export default function Grid({ booking, sums, flash, showMissing }) {
  return (
    <div className="grid-wrap">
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
          const missing = showMissing && t.baaki > 0;
          const cls = [flash[item.id] ? `flash${flash[item.id] % 2}` : '', done ? 'done' : '', missing ? 'missing' : '']
            .filter(Boolean).join(' ');
          return (
            <tr key={item.id} className={cls} data-item={item.id}>
              <th scope="row">
                <Bilingual hi={item.hi} en={item.custom ? 'नया सामान' : item.en} />
                <span className="rowbar" aria-hidden="true"><i style={{ width: `${t.gaya ? Math.min(100, Math.round((t.aaya / t.gaya) * 100)) : 0}%` }} /></span>
              </th>
              <td><Num value={t.gaya} /></td>
              <td className="aaya"><Num value={t.aaya} /></td>
              <td className={t.toota ? 'toota has' : 'toota'}><Num value={t.toota} /></td>
              <td className="baaki">
                {t.baaki < 0 && <span className="extra">+{-t.baaki} ज़्यादा</span>}
                {t.baaki === 0 && <Icon name="check" size={26} label="पूरा" />}
                {t.baaki > 0 && <><Num value={t.baaki} />{missing && <small className="left-tag">बाकी</small>}</>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
    </div>
  );
}
