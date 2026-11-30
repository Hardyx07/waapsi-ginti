// Spoken replies: the phone's own Hindi voice. With no Hindi voice the reply
// stays on screen in big text and a short beep says "look at the screen".

let voice = null;
let audio;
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
  // iPhone Safari only allows speech/audio that starts inside a tap. Replies are
  // spoken after a network call, so unlock both on every touch.
  const unlock = () => {
    try {
      if (!voice) pickVoice();
      if (!unlocked) {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        window.speechSynthesis.speak(u);
        unlocked = true;
      }
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
    } catch { /* ignore */ }
  };
  ['pointerdown', 'touchend', 'keydown'].forEach((e) => window.addEventListener(e, unlock, { capture: true }));
}
let unlocked = false;

export const hasHindiVoice = () => Boolean(voice);
export function onVoiceChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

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
  if (!voice) pickVoice();
  // iOS often returns an empty voice list; lang alone still picks its Hindi voice.
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent);
  if (!supported() || (!voice && !ios)) {
    beep();
    return false;
  }
  const u = new SpeechSynthesisUtterance(text);
  if (voice) u.voice = voice;
  u.lang = voice?.lang || 'hi-IN';
  u.rate = 0.95;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
  return true;
}
