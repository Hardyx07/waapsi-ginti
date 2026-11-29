import { useEffect, useState } from 'react';
import { getBooking, getEvents } from '../db.js';
import { summaryCounts, totals } from '../tally.js';
import { formatDate, summaryText, whatsappUrl } from '../summary.js';
import { Bilingual, Header } from './common.jsx';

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

  const { booking, events } = data;
  const sums = totals(booking, events);
  const { missing, damaged } = summaryCounts(booking, events);
  const text = summaryText(booking, events);

  return (
    <div className="screen summary">
      <Header title="समरी" sub={`${booking.name} · ${formatDate(booking.createdAt)}`} back={`/b/${booking.id}`} navigate={navigate}>
        <span className={`badge ${booking.status}`}>{booking.status === 'open' ? 'चालू' : 'बंद'}</span>
      </Header>
      <main className="content">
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
        <a className="primary wide whatsapp" href={whatsappUrl(text)} target="_blank" rel="noreferrer">
          <Bilingual hi="WhatsApp पर भेजो" en="Send on WhatsApp" />
        </a>
      </footer>
    </div>
  );
}
