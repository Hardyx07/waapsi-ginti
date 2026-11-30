// The bill: a paper-style return receipt (वापसी गिनती रसीद) that can be saved
// as PDF or sent on WhatsApp. Counts come from tally.js only; vehicle and
// supervisor are receipt details stored on the booking.
import { useEffect, useState } from 'react';
import { getBooking, getEvents, reopenBooking, updateBookingDetails } from '../db.js';
import { effectiveBooking, summaryCounts, totals } from '../tally.js';
import { formatDateTime, refNo, summaryText, whatsappUrl } from '../summary.js';
import { Bilingual, Header } from './common.jsx';
import Icon from './icons.jsx';

// Decorative barcode from the reference number (each character -> 4 bars).
function Barcode({ code }) {
  const bars = [];
  [...code].forEach((ch, i) => {
    const c = ch.charCodeAt(0);
    for (let b = 0; b < 4; b++) bars.push({ w: 1 + ((c >> b) & 1) + ((c >> (b + 4)) & 1), gap: 1 + ((c + b + i) % 2) });
  });
  return (
    <div className="barcode" aria-hidden="true">
      {bars.map((b, i) => <i key={i} style={{ width: b.w * 1.2, marginRight: b.gap * 1.2 }} />)}
    </div>
  );
}

function Details({ booking, onSaved }) {
  const [vehicle, setVehicle] = useState(booking.vehicle || '');
  const [supervisor, setSupervisor] = useState(booking.supervisor || '');
  const dirty = vehicle !== (booking.vehicle || '') || supervisor !== (booking.supervisor || '');
  const save = async (e) => {
    e.preventDefault();
    await updateBookingDetails(booking.id, { vehicle, supervisor });
    onSaved({ vehicle: vehicle.trim().toUpperCase(), supervisor: supervisor.trim() });
  };
  return (
    <form className="details" onSubmit={save}>
      <label>
        <span><Icon name="truck" size={15} /> गाड़ी नंबर · Vehicle</span>
        <input value={vehicle} onChange={(e) => setVehicle(e.target.value.toUpperCase())} placeholder="RJ 14 GA 4082" autoComplete="off" autoCapitalize="characters" />
      </label>
      <label>
        <span>सुपरवाइज़र · Supervisor</span>
        <input value={supervisor} onChange={(e) => setSupervisor(e.target.value)} placeholder="नाम · name" autoComplete="off" />
      </label>
      {dirty && <button type="submit" className="small save"><Icon name="check" size={16} /> रसीद में जोड़ो</button>}
    </form>
  );
}

export default function Summary({ id, navigate }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    (async () => {
      const booking = await getBooking(id);
      setData(booking ? { booking, events: await getEvents(id) } : { missing: true });
    })();
  }, [id]);

  if (!data) return <div className="screen" />;
  if (data.missing) return <div className="screen"><Header title="बुकिंग नहीं मिली" sub="Booking not found" back="/" navigate={navigate} /></div>;

  const { events } = data;
  const booking = effectiveBooking(data.booking, events);
  const reopen = async () => { await reopenBooking(booking.id); navigate(`/b/${booking.id}`); };
  const sums = totals(booking, events);
  const { damaged } = summaryCounts(booking, events);
  const rows = booking.items.map((item) => ({ item, t: sums[item.id] }));
  const out = rows.reduce((n, r) => n + r.t.gaya, 0);
  const back = rows.reduce((n, r) => n + r.t.aaya, 0);
  const left = rows.reduce((n, r) => n + Math.max(0, r.t.baaki), 0);
  const ref = refNo(booking);
  const closed = booking.status === 'closed';
  const text = summaryText(booking, events);
  const brokenList = rows.filter((r) => r.t.toota > 0).map((r) => `${r.t.toota} ${r.item.hi}`);
  const leftList = rows.filter((r) => r.t.baaki > 0).map((r) => `${r.t.baaki} ${r.item.hi}`);

  return (
    <div className="screen summary">
      <Header title="हिसाब व रसीद" sub="Bill · Return receipt" back={`/b/${booking.id}`} navigate={navigate} />
      <main className="content">
        <Details booking={booking} onSaved={(patch) => setData((d) => ({ ...d, booking: { ...d.booking, ...patch } }))} />

        <article className="receipt" aria-label="Return receipt">
          <header className="r-head">
            <div>
              <small>बही-खाता पर्ची</small>
              <h2>वापसी गिनती रसीद</h2>
              <p>टेंट हाउस माल वापसी · Return receipt</p>
            </div>
            <span className={`stamp ${closed ? 'done' : ''}`}>
              {closed ? <><Icon name="check" size={16} />बंद</> : 'चालू'}
            </span>
          </header>

          <dl className="r-info">
            <div><dt>बुकिंग</dt><dd>{booking.name}</dd></div>
            <div><dt>तारीख व समय</dt><dd className="mono">{formatDateTime(booking.closedAt || Date.now())}</dd></div>
            <div><dt>गाड़ी नंबर</dt><dd className="mono">{booking.vehicle || '—'}</dd></div>
            <div><dt>सुपरवाइज़र</dt><dd>{booking.supervisor || '—'}</dd></div>
          </dl>

          <p className="r-total">
            <span>कुल सारांश</span>
            <b className="mono">{out} गए · {back} वापस · <em className={left ? 'bad' : 'good'}>{left} बाकी</em></b>
          </p>

          <table className="r-table">
            <thead><tr><th>सामान</th><th>गया</th><th>वापस</th><th>टूटा</th><th>शेष</th></tr></thead>
            <tbody>
              {rows.map(({ item, t }) => (
                <tr key={item.id}>
                  <th scope="row">{item.hi}</th>
                  <td>{t.gaya}</td>
                  <td className="good">{t.aaya}</td>
                  <td className={t.toota ? 'bad' : 'zero'}>{t.toota}</td>
                  <td className={t.baaki > 0 ? 'bad' : 'good'}>{t.baaki < 0 ? `+${-t.baaki}` : t.baaki}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {(brokenList.length > 0 || leftList.length > 0) && (
            <div className="r-notice" role="note">
              <b><Icon name="alert" size={16} /> नुकसान व बाकी सूचना</b>
              {brokenList.length > 0 && <p>टूटा: {brokenList.join(', ')} ({damaged})</p>}
              {leftList.length > 0 && <p>बाकी: {leftList.join(', ')} — पार्टी से वापस लेना है।</p>}
            </div>
          )}
          {!brokenList.length && !leftList.length && (
            <div className="r-notice ok" role="note"><b><Icon name="check" size={16} /> सब सामान सही-सलामत वापस</b></div>
          )}

          <footer className="r-foot">
            <Barcode code={ref} />
            <span className="mono">{ref}</span>
          </footer>
        </article>
      </main>
      <footer className="dock">
        <a className="primary wide wa-solid" href={whatsappUrl(text)} target="_blank" rel="noreferrer">
          <Icon name="whatsapp" size={22} /><Bilingual hi="WhatsApp पर हिसाब भेजें" en="Send bill to the party" />
        </a>
        <div className="dock-row">
          <button type="button" className="secondary" onClick={() => window.print()}>
            <Icon name="download" size={18} /> PDF रसीद
          </button>
          {closed ? (
            <button type="button" className="secondary" onClick={reopen}><Icon name="undo" size={18} /> फिर खोलो</button>
          ) : (
            <button type="button" className="secondary" onClick={() => navigate(`/b/${booking.id}`)}><Icon name="back" size={18} /> गिनती पर</button>
          )}
        </div>
      </footer>
    </div>
  );
}
