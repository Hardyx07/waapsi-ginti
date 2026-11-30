import { useCallback, useEffect, useState } from 'react';
import { fetchConfig, OFFLINE_CONFIG } from './api.js';
import { stripBase, withBase } from './base.js';
import Bookings from './screens/Bookings.jsx';
import NewBooking from './screens/NewBooking.jsx';
import PackUp from './screens/PackUp.jsx';
import Summary from './screens/Summary.jsx';
import TestPage from './screens/TestPage.jsx';

// Tiny router: / , /new , /b/:id , /b/:id/summary , /test
function route(path) {
  if (path === '/test') return { screen: 'test' };
  if (path === '/new') return { screen: 'new' };
  const m = path.match(/^\/b\/([^/]+)(\/summary)?\/?$/);
  if (m) return { screen: m[2] ? 'summary' : 'packup', id: decodeURIComponent(m[1]) };
  return { screen: 'bookings' };
}

export default function App() {
  const [path, setPath] = useState(stripBase(window.location.pathname));
  const [config, setConfig] = useState(OFFLINE_CONFIG);

  useEffect(() => {
    fetchConfig().then(setConfig);
    const onPop = () => setPath(stripBase(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to, { replace = false } = {}) => {
    if (replace) window.history.replaceState(null, '', withBase(to));
    else window.history.pushState(null, '', withBase(to));
    setPath(to);
    window.scrollTo(0, 0);
  }, []);

  const r = route(path);
  if (r.screen === 'test') return <TestPage navigate={navigate} />;
  if (r.screen === 'new') return <NewBooking navigate={navigate} />;
  if (r.screen === 'packup') return <PackUp key={r.id} id={r.id} config={config} navigate={navigate} />;
  if (r.screen === 'summary') return <Summary key={r.id} id={r.id} navigate={navigate} />;
  return <Bookings navigate={navigate} config={config} />;
}
