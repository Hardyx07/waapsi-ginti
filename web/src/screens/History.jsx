// Recent entries from the log, newest first. Undone entries are struck
// through; corrected counts show the old number struck and the new one.
import { name } from '../replies.js';

function entries(events) {
  const ordered = [...events].sort((a, b) => a.seq - b.seq);
  const undone = new Set(ordered.filter((e) => e.type === 'undo').map((e) => e.targetBatch));
  const fixes = new Map();
  for (const e of ordered) {
    if (e.type !== 'correct') continue;
    const key = `${e.targetBatch}|${e.itemId}`;
    fixes.set(key, { ...fixes.get(key), ...(e.qty != null && { qty: e.qty }), ...(e.damaged != null && { damaged: e.damaged }) });
  }
  const batches = new Map();
  for (const e of ordered) {
    if (e.type === 'item' || e.type === 'out') {
      batches.set(e.batch, { batch: e.batch, transcript: e.transcript, rows: [], change: e, undone: undone.has(e.batch) });
      continue;
    }
    if (e.type !== 'add') continue;
    if (!batches.has(e.batch)) batches.set(e.batch, { batch: e.batch, transcript: e.transcript, rows: [], undone: undone.has(e.batch) });
    batches.get(e.batch).rows.push({ ...e, fix: fixes.get(`${e.batch}|${e.itemId}`) });
  }
  return [...batches.values()].reverse();
}

const Count = ({ old, now, suffix }) => (now != null && now !== old
  ? <><s>{old}</s> <b>{now}</b>{suffix}</>
  : <>{old}{suffix}</>);

export default function History({ events, limit = 6 }) {
  const list = entries(events).slice(0, limit);
  if (!list.length) return null;
  return (
    <section className="history" aria-label="Entries">
      <h2>एंट्री · Entries</h2>
      <ol>
        {list.map((b) => (
          <li key={b.batch} className={b.undone ? 'undone' : ''}>
            <span className="rows">
              {b.change?.type === 'item' && <span className="change">+ {b.change.hi} बुकिंग में · {b.change.qty} गई</span>}
              {b.change?.type === 'out' && <span className="change">गया बदला · {b.change.qty} {name(b.change.itemId)}</span>}
              {b.rows.map((r) => (
                <span key={r.itemId}>
                  <Count old={r.qty} now={r.fix?.qty} suffix={` ${name(r.itemId)}`} />
                  {(r.damaged > 0 || r.fix?.damaged != null) && (
                    <>, <Count old={r.damaged || 0} now={r.fix?.damaged} suffix=" टूटी" /></>
                  )}
                </span>
              ))}
              {b.undone && <em> हटाया</em>}
            </span>
            {b.transcript && <small>“{b.transcript}”</small>}
          </li>
        ))}
      </ol>
    </section>
  );
}
