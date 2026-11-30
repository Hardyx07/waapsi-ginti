import { useState } from 'react';
import { addBooking, makeBooking } from '../db.js';
import { CATALOG, COMMON_IDS } from '../parser/items.js';
import Icon from './icons.jsx';
import { Bilingual, Header } from './common.jsx';

const STEPS = [10, 1];

export default function NewBooking({ navigate }) {
  const [name, setName] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [supervisor, setSupervisor] = useState('');
  const [counts, setCounts] = useState(Object.fromEntries(CATALOG.map((c) => [c.id, 0])));
  const [error, setError] = useState('');
  const [all, setAll] = useState(false);
  const shown = all ? CATALOG : CATALOG.filter((c) => COMMON_IDS.includes(c.id) || counts[c.id] > 0);

  const set = (id, value) => setCounts((c) => ({ ...c, [id]: Math.max(0, Math.min(99999, Math.round(value) || 0)) }));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  async function save(e) {
    e.preventDefault();
    if (!name.trim()) { setError('नाम लिखो · Enter a name'); return; }
    if (!total) { setError('कम से कम एक चीज़ · Add at least one item'); return; }
    const booking = makeBooking(name, counts, { vehicle, supervisor });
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
        <div className="field-row">
          <label className="field">
            <Bilingual hi="गाड़ी नंबर" en="Vehicle no. (optional)" />
            <input value={vehicle} onChange={(e) => setVehicle(e.target.value.toUpperCase())} placeholder="RJ 14 GA 4082" autoComplete="off" autoCapitalize="characters" />
          </label>
          <label className="field">
            <Bilingual hi="सुपरवाइज़र" en="Supervisor (optional)" />
            <input value={supervisor} onChange={(e) => setSupervisor(e.target.value)} placeholder="राकेश कुमार" autoComplete="off" />
          </label>
        </div>
        <p className="muted">कितना सामान गया? · How many went out?</p>
        <ul className="steppers">
          {shown.map((c) => (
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
        {!all && (
          <button type="button" className="secondary wide" onClick={() => setAll(true)}>
            <Icon name="plus" size={18} /><Bilingual hi="और सामान (शामियाना, पंखा, कूलर…)" en="More items" />
          </button>
        )}
        {error && <p className="red" role="alert">{error}</p>}
        <button type="submit" className="primary wide">
          <Bilingual hi={`बुकिंग बनाओ (${total})`} en="Create booking" />
        </button>
      </form>
    </div>
  );
}
