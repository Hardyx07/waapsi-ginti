// Small shared pieces of UI.
import { useEffect, useState } from 'react';
import { hasHindiVoice, onVoiceChange } from '../voice/tts.js';
import { getPreference, nextPreference, onThemeChange, setPreference } from '../theme.js';
import Icon from './icons.jsx';
import { withBase } from '../base.js';

const STT_NAMES = { wispr: 'Wispr', deepgram: 'Deepgram', browser: 'ब्राउज़र' };
const THEME = {
  auto: { icon: 'auto', label: 'थीम: अपने-आप (Auto)' },
  light: { icon: 'sun', label: 'थीम: दिन (Light)' },
  dark: { icon: 'moon', label: 'थीम: रात (Dark)' },
};

export function Link({ to, navigate, className, children }) {
  const onClick = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(to);
  };
  return <a href={withBase(to)} className={className} onClick={onClick}>{children}</a>;
}

// Auto -> Light -> Dark, remembered on this phone.
export function ThemeToggle() {
  const [pref, setPref] = useState(getPreference());
  useEffect(() => onThemeChange((p) => setPref(p)), []);
  const { icon, label } = THEME[pref];
  return (
    <button type="button" className="icon-btn" aria-label={`${label}. बदलने के लिए दबाओ`} title={label}
      onClick={() => setPreference(nextPreference(pref))}>
      <Icon name={icon} size={22} />
    </button>
  );
}

export function Header({ title, sub, back, navigate, children }) {
  return (
    <header className="top">
      {back && (
        <button type="button" className="icon-btn back" aria-label="वापस / Back" onClick={() => navigate(back)}>
          <Icon name="back" size={26} />
        </button>
      )}
      <div className="top-title">
        <h1>{title}</h1>
        {sub && <small>{sub}</small>}
      </div>
      {children}
      <ThemeToggle />
    </header>
  );
}

// "सुनना: Deepgram · AI: Gemini · आवाज़: हिंदी"
export function StatusBar({ config, sttOverride, notice, queued = 0 }) {
  const [voice, setVoice] = useState(hasHindiVoice());
  useEffect(() => onVoiceChange(setVoice), []);
  const stt = sttOverride || config.stt;
  return (
    <div className="statusbar" role="status">
      <span className="chip"><Icon name="mic" size={14} />सुनना: <b>{STT_NAMES[stt] || stt}</b></span>
      <span className="chip"><Icon name="sparkle" size={14} />AI: <b className={config.llm ? '' : 'off'}>{config.llm ? 'Gemini' : 'key not set'}</b></span>
      <span className="chip">आवाज़: <b className={voice ? '' : 'off'}>{voice ? 'हिंदी' : 'बीप'}</b></span>
      {queued > 0 && <span className="chip queued"><Icon name="wifiOff" size={14} />{queued} एंट्री नेट का इंतज़ार कर रही हैं</span>}
      {notice && <span className="notice"><Icon name="alert" size={14} />{notice}</span>}
    </div>
  );
}

export function Bilingual({ hi, en }) {
  return (
    <span className="bi">
      <span className="hi">{hi}</span>
      <small>{en}</small>
    </span>
  );
}
