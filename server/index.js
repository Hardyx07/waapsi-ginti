import express from 'express';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleConfig, handleParse, handleStt } from './api.js';

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = join(here, 'public');
const port = Number(process.env.PORT) || 3000;

const app = express();
app.disable('x-powered-by');

const send = (res, { status, body }) => res.status(status).json(body);

app.get('/api/config', (req, res) => send(res, handleConfig()));
app.post('/api/stt', express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '8mb' }),
  async (req, res) => send(res, await handleStt(Buffer.isBuffer(req.body) ? req.body : null, req.query.items)));
app.post('/api/parse', express.json({ limit: '64kb' }), async (req, res) => send(res, await handleParse(req.body)));

app.use('/api', (req, res) => res.status(404).json({ error: 'not found' }));

app.use(express.static(publicDir));

// SPA fallback: any other GET returns the app.
app.use((req, res, next) => {
  const index = join(publicDir, 'index.html');
  if (req.method !== 'GET' || !existsSync(index)) return next();
  res.sendFile(index);
});

app.listen(port, () => console.log(`Waapsi Ginti on http://localhost:${port}`));
