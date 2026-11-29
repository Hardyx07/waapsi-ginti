import express from 'express';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicConfig } from './config.js';

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = join(here, 'public');
const port = Number(process.env.PORT) || 3000;

const app = express();
app.disable('x-powered-by');

app.get('/api/config', (req, res) => res.json(publicConfig()));
app.use('/api', (req, res) => res.status(404).json({ error: 'not found' }));

app.use(express.static(publicDir));

// SPA fallback: any other GET returns the app.
app.use((req, res, next) => {
  const index = join(publicDir, 'index.html');
  if (req.method !== 'GET' || !existsSync(index)) return next();
  res.sendFile(index);
});

app.listen(port, () => console.log(`Waapsi Ginti on http://localhost:${port}`));
