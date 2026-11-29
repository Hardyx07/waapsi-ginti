// Reads provider keys from the environment. Keys never leave the server.

// The placeholders in .env.example must count as "not set".
export function key(name, env = process.env) {
  const value = (env[name] || '').trim();
  return value && !value.startsWith('your-') ? value : '';
}

export function publicConfig(env = process.env) {
  let stt = 'browser';
  if (key('DEEPGRAM_API_KEY', env)) stt = 'deepgram';
  if (key('WISPR_API_KEY', env)) stt = 'wispr';
  return { stt, llm: Boolean(key('GEMINI_API_KEY', env)) };
}
