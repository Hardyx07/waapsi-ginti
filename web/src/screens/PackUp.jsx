import { useCallback, useEffect, useRef, useState } from 'react';
import { appendEvents, closeBooking, getBooking, getEvents } from '../db.js';
import { step, stepFromLlm } from '../engine.js';
import { lastBatch, totals } from '../tally.js';
import { name, replies } from '../replies.js';
import { parseWithAi } from '../api.js';
import { speak } from '../voice/tts.js';
import { Bilingual, Header, StatusBar } from './common.jsx';
import Grid from './Grid.jsx';
import History from './History.jsx';
import Mic from './Mic.jsx';

const QTY_CHOICES = [5, 10, 20, 50];

// Buttons for the open question. Each button just "says" a sentence.
function Questions({ pending, booking, events, say }) {
  if (!pending) return null;
  if (pending.ask === 'confirm') {
    return (
      <div className="questions yesno">
        <button type="button" className="yes" onClick={() => say('haan')}><Bilingual hi="हाँ" en="Yes" /></button>
        <button type="button" className="no" onClick={() => say('nahi')}><Bilingual hi="नहीं" en="No" /></button>
      </div>
    );
  }
  if (pending.ask === 'qty') {
    return (
      <div className="questions">
        {QTY_CHOICES.map((n) => (
          <button type="button" key={n} onClick={() => say(String(n))}>{n}</button>
        ))}
        <button type="button" className="ghost" onClick={() => say('cancel')}><Bilingual hi="छोड़ो" en="Skip" /></button>
      </div>
    );
  }
  // item / which-item: one button per booking item (which-item: items of the last entry)
  const lastItems = new Set(lastBatch(events).map((r) => r.itemId));
  const choices = pending.ask === 'which-item' ? booking.items.filter((i) => lastItems.has(i.id)) : booking.items;
  return (
    <div className="questions">
      {choices.map((i) => (
        <button type="button" key={i.id} onClick={() => say(i.en)}><Bilingual hi={i.hi} en={i.en} /></button>
      ))}
      <button type="button" className="ghost" onClick={() => say('cancel')}><Bilingual hi="छोड़ो" en="Skip" /></button>
    </div>
  );
}

export default function PackUp({ id, config, navigate }) {
  const live = useRef({ booking: null, events: [], pending: null });
  const busy = useRef(false);
  const [view, setView] = useState({ booking: null, events: [], pending: null });
  const [missingBooking, setMissingBooking] = useState(false);
  const [reply, setReply] = useState('');
  const [last, setLast] = useState(null);
  const [flash, setFlash] = useState({});
  const [showMissing, setShowMissing] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [sttNotice, setSttNotice] = useState('');
  const [sttOverride, setSttOverride] = useState(null);

  const publish = (next) => {
    live.current = next;
    setView(next);
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      const booking = await getBooking(id);
      if (!alive) return;
      if (!booking) { setMissingBooking(true); return; }
      const events = await getEvents(id);
      publish({ booking, events, pending: null });
      const text = booking.status === 'closed' ? replies.isClosed() : replies.open(booking);
      setReply(text);
      speak(text);
    })();
    return () => { alive = false; };
  }, [id]);

  // One utterance (spoken, typed or a button) at a time, in order.
  const handle = useCallback(async (transcript, source = 'typed') => {
    const text = String(transcript || '').trim();
    const state = live.current;
    if (!text || !state.booking || busy.current) return;
    busy.current = true;
    try {
      let res = step(state, text, source);
      if (res.unclear && config.llm && !state.pending) {
        setThinking(true);
        try {
          const ai = await parseWithAi(text, state.booking);
          res = { ...stepFromLlm(state, text, ai, source), viaAi: true };
        } catch {
          // AI unavailable: keep the "say it again" reply.
        } finally {
          setThinking(false);
        }
      }

      let events = state.events;
      if (res.events.length) events = [...events, ...(await appendEvents(res.events))];
      let { booking } = state;
      if (res.close) {
        await closeBooking(booking.id);
        booking = { ...booking, status: 'closed' };
      }
      publish({ booking, events, pending: res.pending });

      const changed = [...new Set(res.events.map((e) => e.itemId ?? lastItemOf(events, e.targetBatch)))].filter(Boolean);
      if (changed.length) setFlash((f) => Object.fromEntries([...Object.entries(f), ...changed.map((c) => [c, (f[c] || 0) + 1])]));
      if (res.intent === 'status') setShowMissing(true);
      setReply(res.reply);
      setLast({ text, source, res });
      speak(res.reply);
    } finally {
      busy.current = false;
    }
  }, [config.llm]);

  if (missingBooking) {
    return (
      <div className="screen">
        <Header title="बुकिंग नहीं मिली" sub="Booking not found" back="/" navigate={navigate} />
      </div>
    );
  }
  const { booking, events, pending } = view;
  if (!booking) return <div className="screen" />;

  const sums = totals(booking, events);
  const closed = booking.status === 'closed';

  return (
    <div className="screen packup">
      <Header title={booking.name} sub={booking.nameEn || 'गिनती · Pack-up count'} back="/" navigate={navigate}>
        <button type="button" className="small" onClick={() => navigate(`/b/${booking.id}/summary`)}>समरी</button>
      </Header>
      <StatusBar config={config} sttOverride={sttOverride} notice={sttNotice} />
      <main className="content">
        <Grid booking={booking} sums={sums} flash={flash} showMissing={showMissing} />
        <p className={`reply${thinking ? ' thinking' : ''}`} aria-live="polite">{thinking ? 'समझ रहा हूँ…' : reply}</p>
        {last && <LastEntry last={last} />}
        <History events={events} />
      </main>
      <footer className="dock">
        <Questions pending={pending} booking={booking} events={events} say={(t) => handle(t, 'typed')} />
        {closed ? (
          <button type="button" className="primary wide" onClick={() => navigate(`/b/${booking.id}/summary`)}>
            <Bilingual hi="समरी देखो" en="See summary" />
          </button>
        ) : (
          <Mic
            config={config}
            booking={booking}
            onTranscript={handle}
            onNoise={() => { const t = replies.noise(); setReply(t); speak(t); }}
            onProvider={(provider, notice) => { setSttOverride(provider); setSttNotice(notice || ''); }}
          />
        )}
      </footer>
    </div>
  );
}

function lastItemOf(events, batch) {
  return events.find((e) => e.batch === batch && e.type === 'add')?.itemId;
}

function LastEntry({ last }) {
  const { text, source, res } = last;
  let parsed;
  if (res.unclear) parsed = 'समझ नहीं आया';
  else if (res.pending) parsed = `सवाल: ${res.reply}`;
  else if (res.events.length) {
    parsed = res.events.map((e) => {
      if (e.type === 'undo') return 'हटाया (undo)';
      if (e.type === 'correct') return `बदला → ${e.qty ?? ''} ${name(e.itemId)}${e.damaged != null ? `, ${e.damaged} टूटी` : ''}`;
      return `+${e.qty} ${name(e.itemId)}${e.damaged ? `, ${e.damaged} टूटी` : ''}`;
    }).join(' · ');
  } else parsed = res.intent === 'status' ? 'हिसाब (status)' : '—';
  return (
    <div className="last">
      <small>{source === 'voice' ? '🎙' : '⌨'} आखिरी बात · Last entry{res.viaAi ? ' · AI' : ''}</small>
      <p className="said">“{text}”</p>
      <p className="parsed">{parsed}</p>
    </div>
  );
}
