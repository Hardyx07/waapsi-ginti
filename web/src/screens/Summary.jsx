import { useEffect, useState } from 'react';
import { getBooking, getEvents, reopenBooking } from '../db.js';
import { effectiveBooking, summaryCounts, totals } from '../tally.js';
import { formatDate, summaryText, whatsappUrl } from '../summary.js';
import { Bilingual, Header } from './common.jsx';
import Icon from './icons.jsx';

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
  const { missing, damaged } = summaryCounts(booking, events);
  const text = summaryText(booking, events);

  return (
    <div className="screen summary">
      <Header title="बिल · Invoice" sub={`${booking.name} · ${formatDate(booking.createdAt)}`} back={`/b/${booking.id}`} navigate={navigate}>
        <span className={`badge ${booking.status}`}>{booking.status === 'open' ? 'चालू' : 'बंद'}</span>
      </Header>
      <main className="content">
        <div className="invoice-head">
          <div>
            <b>वापसी गिनती</b>
            <small>Return invoice · वापसी का बिल</small>
          </div>
          <div className="inv-meta">
            <span>No. WG-{String(booking.createdAt || 0).slice(-6)}</span>
            <span>{formatDate(booking.createdAt)}</span>
          </div>
          <h2>{booking.name}</h2>
        </div>
        <div className="totals">
          <div className={missing ? 'red' : 'green'}><b>{missing}</b><Bilingual hi="बाकी" en="Missing" /></div>
          <div><b>{damaged}</b><Bilingual hi="टूटा" en="Damaged" /></div>
        </div>
        <table className="grid compact">
          <thead>
            <tr><th /><th>गया</th><th>आया</th><th>टूटा</th><th>बाकी</th></tr>
          </thead>
          <tbody>
            {booking.items.map((item) => {
              const t = sums[item.id];
              return (
                <tr key={item.id} className={t.baaki > 0 ? 'missing' : 'done'}>
                  <th scope="row"><Bilingual hi={item.hi} en={item.en} /></th>
                  <td>{t.gaya}</td><td>{t.aaya}</td><td>{t.toota}</td>
                  <td>{t.baaki < 0 ? `+${-t.baaki}` : t.baaki}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <pre className="preview" aria-label="WhatsApp message">{text}</pre>
      </main>
      <footer className="dock">
        <button type="button" className="primary wide" onClick={() => window.print()}>
          <Icon name="download" size={20} /><Bilingual hi="बिल डाउनलोड करो (PDF)" en="Download invoice" />
        </button>
        <a className="secondary wide wa" href={whatsappUrl(text)} target="_blank" rel="noreferrer">
          <Icon name="whatsapp" size={20} /><Bilingual hi="WhatsApp पर भेजो" en="Send on WhatsApp" />
        </a>
        {booking.status === 'closed' && (
          <button type="button" className="secondary wide" onClick={reopen}>
            <Bilingual hi="बुकिंग फिर से खोलो" en="Reopen booking" />
          </button>
        )}
      </footer>
    </div>
  );
}
