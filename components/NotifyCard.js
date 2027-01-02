'use client';
import { useEffect, useState } from 'react';
import { useApp } from './App';

// For people who approve requests: turns on notifications on this phone.
export default function NotifyCard() {
  const { store, toast } = useApp(), [state, setState] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { let on = true; store.push?.state().then(s => on && setState(s)).catch(() => on && setState('no')); return () => { on = false; }; }, [store]);
  if (!store.push || !state) return null;
  const run = async (f, done) => { setBusy(true); try { await f(); toast(done); } catch (e) { console.error(e); toast('Not changed: ' + (e.message || e.code)); } setState(await store.push.state().catch(() => 'no')); setBusy(false); };
  if (state === 'on') return <div className="row between"><small>Phone notifications are on for this device.</small><button disabled={busy} onClick={() => run(store.push.off, 'Notifications are off on this device')}>Turn off</button></div>;
  return <div className="card"><h3>Phone notifications</h3>{{
    ready: <><p>Get a notification on this phone when something needs your approval.</p><button className="main" disabled={busy} onClick={() => run(store.push.on, 'Notifications are on for this device')}>{busy ? 'Turning on…' : 'Turn on notifications'}</button></>,
    blocked: <p>Notifications for P-ROLL are blocked on this device. Allow them in the browser or phone settings, then open P-ROLL again.</p>,
    home: <p>On an iPhone, first add P-ROLL to the Home Screen (Share, then Add to Home Screen) and open it from there.</p>,
    setup: <p>Notifications need one more key from Firebase. See step 11 in the README.</p>,
    no: <p>This browser cannot show notifications.</p>,
  }[state]}</div>;
}
