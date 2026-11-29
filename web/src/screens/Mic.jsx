// Input dock: typed input (voice arrives in phase 4).
import { useState } from 'react';

export default function Mic({ onTranscript }) {
  const [text, setText] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    onTranscript(text, 'typed');
    setText('');
  };
  return (
    <form className="typed" onSubmit={submit}>
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="या लिखो · or type: 20 kursi" aria-label="Type an entry" autoComplete="off" />
      <button type="submit">↵</button>
    </form>
  );
}
