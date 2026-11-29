import { useState } from 'react';
import { addBooking, makeBooking } from '../db.js';
import { CATALOG } from '../parser/items.js';
import { Bilingual, Header } from './common.jsx';

const STEPS = [10, 1];

export default function NewBooking({ navigate }) {
  const [name, setName] = useState('');
  const [counts, setCounts] = useState(Object.fromEntries(CATALOG.map((c) => [c.id, 0])));
  const [error, setError] = useState('');

  const set = (id, value) => setCounts((c) => ({ ...c, [id]: Math.max(0, Math.min(99999, Math.round(value) || 0)) }));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  async function save(e) {
    e.preventDefault();
    if (!name.trim()) { setError('नाम लिखो · Enter a name'); return; }
    if (!total) { setError('कम से कम एक चीज़ · Add at least one item'); return; }
    const booking = makeBooking(name, counts);
    await addBooking(booking);
    navigate(`/b/${booking.id}`, { replace: true });
  }

  return (
    <div className="screen">
      <Header title="नई बुकिंग" sub="New booking" back="/" navigate={navigate} />
      <form className="content form" onSubmit={save}>
        <label className="field">
          <Bilingual hi="नाम" en="Booking name" />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="वर्मा जी की शादी" autoComplete="off" />
        </label>
        <p className="muted">कितना सामान गया? · How many went out?</p>
        <ul className="steppers">
          {CATALOG.map((c) => (
            <li key={c.id}>
              <Bilingual hi={c.hi} en={c.en} />
              <div className="stepper">
                {STEPS.map((s) => (
                  <button type="button" key={`-${s}`} onClick={() => set(c.id, counts[c.id] - s)} aria-label={`${c.en} minus ${s}`}>−{s}</button>
                ))}
                <input
                  type="number" inputMode="numeric" min="0" value={counts[c.id] || ''} placeholder="0"
                  aria-label={`${c.en} count`} onChange={(e) => set(c.id, Number(e.target.value))}
                />
                {[...STEPS].reverse().map((s) => (
                  <button type="button" key={`+${s}`} onClick={() => set(c.id, counts[c.id] + s)} aria-label={`${c.en} plus ${s}`}>+{s}</button>
                ))}
              </div>
            </li>
          ))}
        </ul>
        {error && <p className="red">{error}</p>}
        <button type="submit" className="primary wide">
          <Bilingual hi={`बुकिंग बनाओ (${total})`} en="Create booking" />
        </button>
      </form>
    </div>
  );
}
