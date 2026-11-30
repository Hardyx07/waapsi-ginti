// Hold-to-talk recorder. Records with MediaRecorder, tracks loudness with an
// AnalyserNode, then converts to 16 kHz mono 16-bit WAV in the browser
// (decode -> OfflineAudioContext resample -> encode).

const TARGET_RATE = 16000;
// Peak RMS below this means nobody really spoke (about -40 dBFS).
export const SILENCE_RMS = 0.01;

export function encodeWav(samples, rate = TARGET_RATE) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const text = (offset, s) => [...s].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => {
    const v = Math.max(-1, Math.min(1, s));
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  });
  return new Blob([buffer], { type: 'audio/wav' });
}

async function toWav16k(blob, info) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    Object.assign(info, { decodedSeconds: +decoded.duration.toFixed(2), sourceSampleRate: decoded.sampleRate, sourceChannels: decoded.numberOfChannels });
    const length = Math.max(1, Math.ceil(decoded.duration * TARGET_RATE));
    const offline = new OfflineAudioContext(1, length, TARGET_RATE);
    const src = offline.createBufferSource();
    src.buffer = decoded; // a mono destination downmixes the channels
    src.connect(offline.destination);
    src.start();
    const rendered = await offline.startRendering();
    return encodeWav(rendered.getChannelData(0));
  } finally {
    ctx.close();
  }
}

export const canRecord = () => typeof window !== 'undefined'
  && Boolean(navigator.mediaDevices?.getUserMedia) && typeof window.MediaRecorder !== 'undefined';

// One recorder per screen. The mic stream stays open between presses so the
// next press starts instantly; release() frees it.
export function createRecorder({ onLevel } = {}) {
  let stream = null;
  let ctx = null;
  let analyser = null;
  let rec = null;
  let chunks = [];
  let peak = 0;
  let raf = 0;
  let startedAt = 0;

  async function ensure() {
    if (stream) return;
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
  }

  function meter() {
    const data = new Float32Array(analyser.fftSize);
    const tick = () => {
      analyser.getFloatTimeDomainData(data);
      let sum = 0;
      for (const v of data) sum += v * v;
      const rms = Math.sqrt(sum / data.length);
      peak = Math.max(peak, rms);
      onLevel?.(Math.min(1, rms * 8));
      raf = requestAnimationFrame(tick);
    };
    tick();
  }

  return {
    async start() {
      await ensure();
      if (ctx.state === 'suspended') await ctx.resume();
      chunks = [];
      peak = 0;
      startedAt = performance.now();
      rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.start();
      meter();
      return { mimeType: rec.mimeType, track: stream.getAudioTracks()[0]?.label || '?', contextRate: ctx.sampleRate, contextState: ctx.state };
    },
    // Resolves { wav, peak, ms } (wav is null when nothing was recorded).
    stop() {
      cancelAnimationFrame(raf);
      onLevel?.(0);
      if (!rec || rec.state === 'inactive') return Promise.resolve({ wav: null, peak: 0, ms: 0 });
      const ms = performance.now() - startedAt;
      return new Promise((resolve, reject) => {
        rec.onstop = async () => {
          const blob = new Blob(chunks, { type: rec.mimeType });
          const info = { mimeType: rec.mimeType, chunks: chunks.length, recordedBytes: blob.size };
          try {
            const wav = blob.size ? await toWav16k(blob, info) : null;
            resolve({ wav, peak, ms, info: { ...info, wavBytes: wav?.size ?? 0 } });
          } catch (err) {
            err.info = info;
            reject(err);
          }
        };
        rec.stop();
      });
    },
    release() {
      cancelAnimationFrame(raf);
      if (rec?.state === 'recording') rec.stop();
      stream?.getTracks().forEach((t) => t.stop());
      ctx?.close();
      stream = null;
      ctx = null;
    },
  };
}
