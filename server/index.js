import dns from 'node:dns';
import net from 'node:net';
import express from 'express';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicConfig } from './config.js';
import { transcribe } from './stt.js';
import { parseWithGemini } from './llm.js';

// Many Indian networks (e.g. NAT64/IPv6 mobile and home ISPs) hand out IPv6
// addresses that can't be reached from Docker. Node's default 250 ms IPv6->IPv4
// fallback then times out ("fetch failed"). Prefer IPv4 and give each attempt longer.
dns.setDefaultResultOrder('ipv4first');
net.setDefaultAutoSelectFamilyAttemptTimeout(2500);

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = join(here, 'public');
const port = Number(process.env.PORT) || 3000;

const app = express();
app.disable('x-powered-by');

app.get('/api/config', (req, res) => res.json(publicConfig()));

// Item names arrive as ?items=कुर्सी,kursi,... and are used as speech hints.
const itemHints = (raw) => String(raw || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 40);

app.post('/api/stt', express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '8mb' }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length < 100) return res.status(400).json({ error: 'no audio' });
  try {
    const transcript = await transcribe(req.body, itemHints(req.query.items));
    // Local diagnostics: how much audio arrived and what came back.
    const seconds = Math.max(0, (req.body.length - 44) / 32000).toFixed(1);
    console.log(`stt: ${(req.body.length / 1024).toFixed(0)} KB (~${seconds} s) -> ${JSON.stringify(transcript)}`);
    res.json({ transcript });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    console.warn('stt failed:', err.message, err.cause?.code || '');
    res.status(502).json({ error: 'stt failed' });
  }
});

app.post('/api/parse', express.json({ limit: '64kb' }), async (req, res) => {
  const { transcript, items, kind } = req.body || {};
  if (typeof transcript !== 'string' || !transcript.trim() || !Array.isArray(items)) {
    return res.status(400).json({ error: 'transcript and items required' });
  }
  try {
    res.json(await parseWithGemini(transcript.slice(0, 500), items.slice(0, 40), process.env, kind === 'booking' ? 'booking' : 'count'));
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    console.warn('parse failed:', err.message, err.cause?.code || '');
    res.status(502).json({ error: 'parse failed' });
  }
});

app.use('/api', (req, res) => res.status(404).json({ error: 'not found' }));

app.use(express.static(publicDir));

// SPA fallback: any other GET returns the app.
app.use((req, res, next) => {
  const index = join(publicDir, 'index.html');
  if (req.method !== 'GET' || !existsSync(index)) return next();
  res.sendFile(index);
});

app.listen(port, () => console.log(`Waapsi Ginti on http://localhost:${port}`));
