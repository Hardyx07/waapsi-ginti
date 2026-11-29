import { useEffect, useState } from 'react';
import { getEvents, listBookings } from '../db.js';
import { summaryCounts, totals } from '../tally.js';
import { formatDate } from '../summary.js';
import { Bilingual, Header, Link, StatusBar } from './common.jsx';

export default function Bookings({ navigate, config }) {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const bookings = await listBookings();
      const withCounts = await Promise.all(bookings.map(async (b) => {
        const events = await getEvents(b.id);
        const sums = Object.values(totals(b, events));
        return {
          booking: b,
          out: sums.reduce((n, t) => n + t.gaya, 0),
          back: sums.reduce((n, t) => n + t.aaya, 0),
          ...summaryCounts(b, events),
        };
      }));
      if (alive) setRows(withCounts);
    })();
    return () => { alive = false; };
  }, []);

  return (
    <div className="screen">
      <Header title="वापसी गिनती" sub="Waapsi Ginti · बुकिंग / Bookings" />
      <StatusBar config={config} />
      <main className="content">
        {rows === null && <p className="muted">…</p>}
        {rows?.length === 0 && <p className="muted">कोई बुकिंग नहीं। No bookings yet.</p>}
        <ul className="cards">
          {rows?.map(({ booking: b, out, back, missing, damaged }) => (
            <li key={b.id}>
              <Link to={b.status === 'closed' ? `/b/${b.id}/summary` : `/b/${b.id}`} navigate={navigate} className="card">
                <div className="card-head">
                  <Bilingual hi={b.name} en={b.nameEn || formatDate(b.createdAt)} />
                  <span className={`badge ${b.status}`}>
                    {b.status === 'open' ? 'चालू · Open' : 'बंद · Closed'}
                  </span>
                </div>
                <div className="card-meta">
                  <span><b>{back}</b> / {out} आया</span>
                  {missing > 0 && <span className="red">{missing} बाकी</span>}
                  {damaged > 0 && <span>{damaged} टूटा</span>}
                  <span className="muted">{formatDate(b.createdAt)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        <button type="button" className="primary wide" onClick={() => navigate('/new')}>
          <Bilingual hi="+ नई बुकिंग" en="New booking" />
        </button>
        <p className="footer-link">
          <Link to="/test" navigate={navigate}>/test · टेस्ट</Link>
        </p>
      </main>
    </div>
  );
}
