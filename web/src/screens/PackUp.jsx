import { useCallback, useEffect, useRef, useState } from 'react';
import { appendEvents, closeBooking, dropQueued, getBooking, getEvents, queueAudio, queuedFor, reopenBooking } from '../db.js';
import { step, stepFromAgent, stepFromLlm } from '../engine.js';
import { effectiveBooking, lastBatch, totals } from '../tally.js';
import { name, replies } from '../replies.js';
import { parseWithAgent, parseWithAi, sttDetail, transcribe } from '../api.js';
import { speak } from '../voice/tts.js';
import { agentContext } from '../agentContext.js';
import { vlog } from '../voice/debug.js';
import { Bilingual, Header, StatusBar } from './common.jsx';
import Grid from './Grid.jsx';
import History from './History.jsx';
import Mic from './Mic.jsx';
import Icon from './icons.jsx';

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
  if (pending.ask === 'pick') {
    return (
      <div className="questions yesno">
        {pending.options.map((n) => (
          <button type="button" key={n} className="pick" onClick={() => say(String(n))}>{n}</button>
        ))}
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
  const addable = pending.ask === 'item' && pending.word;
  return (
    <div className="questions">
      {addable && (
        <button type="button" className="add" onClick={() => say(`${pending.word} bhi add karo`)}>
          <Bilingual hi={`+ ${pending.word} जोड़ो`} en="Add to booking" />
        </button>
      )}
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
  const lastReply = useRef('');
  const history = useRef([]);
  const [view, setView] = useState({ booking: null, events: [], pending: null });
  const [missingBooking, setMissingBooking] = useState(false);
  const [reply, setReply] = useState('');
  const [last, setLast] = useState(null);
  const [flash, setFlash] = useState({});
  const [showMissing, setShowMissing] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [sttNotice, setSttNotice] = useState('');
  const [sttOverride, setSttOverride] = useState(null);
  const [queued, setQueued] = useState(0);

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
      lastReply.current = text;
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
      const st = { ...state, lastReply: lastReply.current };
      let res = step(st, text, source);
      // Gemini first when online: it sees the booking's numbers, the recent talk
      // and Deepgram's other guesses. Simple replies to a question (haan / nahi /
      // a button) and offline use stay on the rules.
      const simpleAnswer = state.pending && ['yes', 'no', 'answer-qty', 'answer-item'].includes(res.intent) && !res.unclear;
      const useAgent = config.llm && navigator.onLine && source !== 'button' && !simpleAnswer;
      if (useAgent) {
        setThinking(true);
        try {
          const ai = await parseWithAgent(text, agentContext(st, history.current, source === 'voice' ? sttDetail(text) : null));
          vlog('gemini understood', ai);
          res = { ...stepFromAgent(st, text, ai, source), viaAi: true };
        } catch (err) {
          vlog('gemini failed, using rules', String(err?.message || err));
        } finally {
          setThinking(false);
        }
      } else if (res.unclear && config.llm && !state.pending) {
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
      if (res.reopen) {
        await reopenBooking(booking.id);
        booking = { ...booking, status: 'open' };
      }
      publish({ booking, events, pending: res.pending });
      vlog('app understood', {
        said: text, source, intent: res.intent, understood: !res.unclear, viaAi: Boolean(res.viaAi),
        saved: res.events.map((e) => `${e.type} ${e.itemId ?? ''} ${e.qty ?? ''}${e.damaged ? ` (${e.damaged} broken)` : ''}`.trim()),
        question: res.pending?.ask ?? null, reply: res.reply,
      });

      const changed = [...new Set(res.events.map((e) => e.itemId ?? lastItemOf(events, e.targetBatch)))].filter(Boolean);
      if (changed.length) setFlash((f) => Object.fromEntries([...Object.entries(f), ...changed.map((c) => [c, (f[c] || 0) + 1])]));
      if (res.intent === 'status') setShowMissing(true);
      lastReply.current = res.reply;
      history.current = [...history.current, { said: text, reply: res.reply }].slice(-4);
      setReply(res.reply);
      setLast({ text, source, res });
      speak(res.reply);
    } finally {
      busy.current = false;
    }
  }, [config.llm]);

  // Recordings saved while offline are transcribed and applied in order.
  const draining = useRef(false);
  const drainQueue = useCallback(async () => {
    if (draining.current || !navigator.onLine) return;
    draining.current = true;
    try {
      const rows = await queuedFor(id);
      setQueued(rows.length);
      const { booking, events: log } = live.current;
      const hints = booking ? effectiveBooking(booking, log).items.flatMap((i) => [i.hi, i.en]) : [];
      for (const row of rows) {
        let text;
        try {
          text = await transcribe(row.wav, hints);
        } catch {
          break; // still no luck: try again next time we're online
        }
        // Wait for any entry the user is making right now, then apply this one.
        while (busy.current) await new Promise((r) => setTimeout(r, 150));
        await dropQueued(row.id);
        setQueued((n) => Math.max(0, n - 1));
        if (text.trim()) await handle(text, 'voice');
      }
    } finally {
      draining.current = false;
    }
  }, [id, handle]);

  useEffect(() => {
    if (!view.booking) return undefined;
    drainQueue();
    window.addEventListener('online', drainQueue);
    return () => window.removeEventListener('online', drainQueue);
  }, [view.booking?.id, drainQueue]);

  const onOffline = async (wav) => {
    await queueAudio(id, wav);
    setQueued((n) => n + 1);
    const text = replies.offline();
    setReply(text);
    speak(text);
  };

  if (missingBooking) {
    return (
      <div className="screen">
        <Header title="बुकिंग नहीं मिली" sub="Booking not found" back="/" navigate={navigate} />
      </div>
    );
  }
  const { booking: stored, events, pending } = view;
  if (!stored) return <div className="screen" />;
  // Items added and गया counts fixed by voice come from the log.
  const booking = effectiveBooking(stored, events);
  const hints = booking.items.flatMap((i) => [i.hi, i.en]);

  const sums = totals(booking, events);
  const closed = booking.status === 'closed';

  return (
    <div className="screen packup">
      <Header title={booking.name} sub={booking.nameEn || 'गिनती · Pack-up count'} back="/" navigate={navigate}>
        <button type="button" className="icon-btn" aria-label="समरी / Summary" title="समरी / Summary" onClick={() => navigate(`/b/${booking.id}/summary`)}><Icon name="list" size={22} /></button>
      </Header>
      <StatusBar config={config} sttOverride={sttOverride} notice={sttNotice} queued={queued} />
      <main className="content">
        <Grid booking={booking} sums={sums} flash={flash} showMissing={showMissing} />
        {last && <LastEntry last={last} />}
        <History events={events} />
      </main>
      <footer className="dock">
        <p className={`reply${thinking ? ' thinking' : ''}`} aria-live="polite">{thinking ? 'समझ रहा हूँ…' : reply}</p>
        <Questions pending={pending} booking={booking} events={events} say={(t) => handle(t, 'button')} />
        {closed && !pending ? (
          <div className="closed-actions">
            <button type="button" className="primary wide" onClick={() => navigate(`/b/${booking.id}/summary`)}>
              <Bilingual hi="समरी देखो" en="See summary" />
            </button>
            <button type="button" className="secondary wide" onClick={() => handle('booking kholo', 'button')}>
              <Bilingual hi="फिर से खोलो" en="Reopen booking" />
            </button>
          </div>
        ) : (
          <Mic
            config={config}
            hints={hints}
            hintsKey={`${booking.id}:${booking.items.length}`}
            onTranscript={handle}
            onNoise={() => { const t = replies.noise(); vlog('reply: noise (nothing saved)', { reply: t }); setReply(t); speak(t); }}
            onProvider={(provider, notice) => { setSttOverride(provider); setSttNotice(notice || ''); }}
            onOffline={onOffline}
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
      if (e.type === 'item') return `+ ${e.hi} बुकिंग में (${e.qty} गई)`;
      if (e.type === 'out') return `गया → ${e.qty} ${name(e.itemId)}`;
      if (e.type === 'correct') return `बदला → ${e.qty ?? ''} ${name(e.itemId)}${e.damaged != null ? `, ${e.damaged} टूटी` : ''}`;
      return `+${e.qty} ${name(e.itemId)}${e.damaged ? `, ${e.damaged} टूटी` : ''}`;
    }).join(' · ');
  } else parsed = res.intent === 'status' ? 'हिसाब (status)' : '—';
  return (
    <div className="last">
      <small><Icon name={source === 'voice' ? 'mic' : 'keyboard'} size={14} /> आखिरी बात · Last entry{res.viaAi ? ' · AI' : ''}</small>
      <p className="said">“{text}”</p>
      <p className="parsed">{parsed}</p>
    </div>
  );
}
