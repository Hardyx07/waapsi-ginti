import { useCallback, useEffect, useRef, useState } from 'react';
import { addBooking, bookingFromDraft, getEvents, listBookings } from '../db.js';
import { summaryCounts, totals } from '../tally.js';
import { formatDate } from '../summary.js';
import { CATALOG } from '../parser/items.js';
import { bookingReplies, stepFromAiBooking, stepNewBooking } from '../bookingVoice.js';
import { parseBookingWithAi } from '../api.js';
import { speak } from '../voice/tts.js';
import { vlog } from '../voice/debug.js';
import { Bilingual, Header, Link, StatusBar } from './common.jsx';
import Mic from './Mic.jsx';

const HINTS = CATALOG.flatMap((c) => [c.hi, c.en]);
const HELLO = 'नई बुकिंग: माइक दबाओ और बोलो — "वर्मा जी की शादी, सौ कुर्सी, दस टेबल"।';

function BookingCard({ row, navigate }) {
  const { booking: b, out, back, missing, damaged } = row;
  const pct = out ? Math.min(100, Math.round((back / out) * 100)) : 0;
  return (
    <li>
      <Link to={b.status === 'closed' ? `/b/${b.id}/summary` : `/b/${b.id}`} navigate={navigate} className="card">
        <div className="card-head">
          <Bilingual hi={b.name} en={b.nameEn || formatDate(b.createdAt)} />
          <span className={`badge ${b.status}`}>{b.status === 'open' ? 'चालू · Open' : 'बंद · Closed'}</span>
        </div>
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={out} aria-valuenow={back} aria-label="आया / गया">
          <span style={{ width: `${pct}%` }} />
        </div>
        <div className="card-meta">
          <span><b>{back}</b> / {out} आया</span>
          {missing > 0 && <span className="tag danger">{missing} बाकी</span>}
          {damaged > 0 && <span className="tag warn">{damaged} टूटा</span>}
          {!missing && out > 0 && <span className="tag ok">सब आ गया</span>}
          <span className="muted date">{formatDate(b.createdAt)}</span>
        </div>
      </Link>
    </li>
  );
}

// Across every open booking: how much is still out there.
function Today({ rows }) {
  const open = rows.filter((r) => r.booking.status === 'open');
  const out = open.reduce((n, r) => n + r.out, 0);
  const back = open.reduce((n, r) => n + Math.min(r.back, r.out), 0);
  const pending = open.reduce((n, r) => n + r.missing, 0);
  const pct = out ? Math.round((back / out) * 100) : 0;
  return (
    <section className="overview" aria-label="Today">
      <div className="ov-top">
        <div className="ov-pct">{open.length}</div>
        <div className="ov-label">
          <b>चालू बुकिंग</b>
          <small>Active bookings · {pct}% सामान वापस</small>
        </div>
      </div>
      <div className="bar"><span style={{ width: `${pct}%` }} /></div>
      <dl className="ov-stats">
        <div><dt>बाहर · Out</dt><dd>{out}</dd></div>
        <div><dt>आया · Back</dt><dd>{back}</dd></div>
        <div><dt>बाकी · Left</dt><dd className={pending ? 'red' : 'green'}>{pending}</dd></div>
      </dl>
    </section>
  );
}

export default function Bookings({ navigate, config }) {
  const [rows, setRows] = useState(null);
  const [reply, setReply] = useState(HELLO);
  const [voice, setVoice] = useState({ pending: null, draft: null });
  const [thinking, setThinking] = useState(false);
  const live = useRef(voice);
  const busy = useRef(false);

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

  // Voice booking: one utterance at a time.
  const handle = useCallback(async (transcript, source = 'typed') => {
    const text = String(transcript || '').trim();
    if (!text || busy.current) return;
    busy.current = true;
    try {
      const state = live.current;
      let res = stepNewBooking(state, text);
      if (res.unclear && config.llm) {
        setThinking(true);
        try {
          res = stepFromAiBooking(state, await parseBookingWithAi(text, CATALOG));
        } catch {
          // keep the rule-based reply
        } finally {
          setThinking(false);
        }
      }
      vlog('new booking', { said: text, source, question: res.pending, draft: res.draft, create: Boolean(res.create), reply: res.reply });
      setReply(res.reply);
      speak(res.reply);
      if (res.create) {
        const booking = bookingFromDraft(res.create);
        await addBooking(booking);
        navigate(`/b/${booking.id}`);
        return;
      }
      live.current = { pending: res.pending, draft: res.draft };
      setVoice(live.current);
    } finally {
      busy.current = false;
    }
  }, [config.llm, navigate]);

  return (
    <div className="screen home">
      <Header title="वापसी गिनती" sub="Waapsi Ginti · बुकिंग / Bookings" />
      <StatusBar config={config} />
      <main className="content">
        {rows === null && <p className="muted">…</p>}
        {rows?.length > 0 && <Today rows={rows} />}
        {rows?.length === 0 && (
          <div className="convo empty">
            <p>अभी कोई बुकिंग नहीं। नीचे माइक दबाकर बोलो: <b>“वर्मा जी की शादी, सौ कुर्सी, दस टेबल”</b>।</p>
            <small>No bookings yet. Create one by voice below, or with the form.</small>
          </div>
        )}
        {['open', 'closed'].map((status) => {
          const list = rows?.filter((r) => r.booking.status === status) || [];
          if (!list.length) return null;
          return (
            <section key={status}>
              <h2 className="section-h">
                <span>{status === 'open' ? 'चालू' : 'बंद'}</span><small>{status === 'open' ? 'Active' : 'Closed'}</small><em>{list.length}</em>
              </h2>
              <ul className="cards">
                {list.map((row) => <BookingCard key={row.booking.id} row={row} navigate={navigate} />)}
              </ul>
            </section>
          );
        })}
        <button type="button" className="secondary wide" onClick={() => navigate('/new')}>
          <Bilingual hi="+ फ़ॉर्म से नई बुकिंग" en="New booking (form)" />
        </button>
        <p className="footer-link">
          <Link to="/test" navigate={navigate}>/test · टेस्ट</Link>
        </p>
      </main>
      <footer className="dock">
        {voice.draft?.items?.length > 0 && (
          <div className="draft" aria-label="New booking draft">
            <b>{voice.draft.name || '—'}</b>
            <span>{voice.draft.items.map((i) => `${i.out} ${i.hi}`).join(' · ')}</span>
          </div>
        )}
        <p className={`reply${thinking ? ' thinking' : ''}`} aria-live="polite">{thinking ? 'समझ रहा हूँ…' : reply}</p>
        {voice.pending === 'confirm' && (
          <div className="questions yesno">
            <button type="button" className="yes" onClick={() => handle('haan')}><Bilingual hi="हाँ, बनाओ" en="Yes, create" /></button>
            <button type="button" className="no" onClick={() => handle('nahi')}><Bilingual hi="नहीं" en="No" /></button>
          </div>
        )}
        <Mic
          config={config}
          hints={HINTS}
          hintsKey="home"
          onTranscript={handle}
          onNoise={() => { const t = bookingReplies.noise(); setReply(t); speak(t); }}
          onProvider={() => {}}
          placeholder="या लिखो: Verma ji ki shaadi, 100 kursi"
        />
      </footer>
    </div>
  );
}
