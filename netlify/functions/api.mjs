// Netlify Function serving /api/config, /api/stt and /api/parse with the same
// code as the Docker server (server/api.js). Keys come from Netlify's
// environment variables and stay on Netlify's side.
import { handleConfig, handleParse, handleStt } from '../../server/api.js';

const reply = ({ status, body }) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

export default async (req) => {
  const url = new URL(req.url);
  const route = url.pathname.replace(/\/+$/, '').split('/').pop();

  if (route === 'config' && req.method === 'GET') return reply(handleConfig());
  if (route === 'stt' && req.method === 'POST') {
    const audio = Buffer.from(await req.arrayBuffer());
    return reply(await handleStt(audio, url.searchParams.get('items')));
  }
  if (route === 'parse' && req.method === 'POST') {
    const body = await req.json().catch(() => null);
    return reply(await handleParse(body));
  }
  return reply({ status: 404, body: { error: 'not found' } });
};

export const config = { path: ['/api/config', '/api/stt', '/api/parse'] };
