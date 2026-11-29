// Spoken replies: the phone's own Hindi voice. With no Hindi voice the reply
// stays on screen in big text and a short beep says "look at the screen".

let voice = null;
const listeners = new Set();
const supported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

function pickVoice() {
  if (!supported()) return;
  const voices = window.speechSynthesis.getVoices();
  voice = voices.find((v) => /^hi/i.test(v.lang)) || null;
  listeners.forEach((fn) => fn(Boolean(voice)));
}

if (supported()) {
  pickVoice();
  window.speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}

export const hasHindiVoice = () => Boolean(voice);
export function onVoiceChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

let audio;
export function beep(freq = 880, ms = 140) {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.2, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + ms / 1000);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + ms / 1000);
  } catch {
    // No audio at all: the big reply text is still on screen.
  }
}

export function stopSpeaking() {
  if (supported()) window.speechSynthesis.cancel();
}

// Returns true if the reply was spoken.
export function speak(text) {
  if (!supported() || !voice) {
    beep();
    return false;
  }
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = 0.95;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
  return true;
}
