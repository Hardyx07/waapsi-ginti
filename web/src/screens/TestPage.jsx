// /test: runs the shared test cases in the browser. No mic, no keys.
import { useMemo } from 'react';
import { runAll } from '../testrunner.js';
import { Header } from './common.jsx';
import Icon from './icons.jsx';

export default function TestPage({ navigate }) {
  const results = useMemo(() => runAll(), []);
  const passed = results.filter((r) => r.pass).length;
  const all = passed === results.length;

  return (
    <div className="screen testpage">
      <Header title="टेस्ट · Tests" sub="Parser + tally, in this browser, no keys" back="/" navigate={navigate} />
      <main className="content">
        <p className={`test-total ${all ? 'green' : 'red'}`} data-testid="test-total">
          <Icon name={all ? 'check' : 'x'} size={26} /> {passed} / {results.length} {all ? 'सब पास · all passing' : 'pass'}
        </p>
        <ol className="tests">
          {results.map((r) => (
            <li key={r.id} className={r.pass ? 'pass' : 'fail'}>
              <div className="test-head">
                <b><Icon name={r.pass ? 'check' : 'x'} size={16} /> {r.id}</b> <span>{r.title}</span>
              </div>
              <table>
                <tbody>
                  {r.checks.map((c, i) => (
                    <tr key={i} className={c.pass ? '' : 'bad'}>
                      <td className="say">{c.say}</td>
                      <td>{c.label}</td>
                      <td>{c.expected}</td>
                      <td>{c.pass ? <Icon name="check" size={14} label="pass" /> : c.actual}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </li>
          ))}
        </ol>
      </main>
    </div>
  );
}
