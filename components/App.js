'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { openStore, isTrial } from '@/lib/store';
import { DEFAULTS } from '@/lib/format';
import Login from './Login';
import Shell from './Shell';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const SHARED = ['staff', 'items', 'settings', 'locks'], OWNER = ['pay', 'itemRates', 'shares', 'opening'];

// Live rows of one collection. `filter` is [from, to] on the date, or { field: value }. null until they arrive.
export function useRows(coll, filter) {
  const { store, toast } = useApp(), key = coll + JSON.stringify(filter), [got, setGot] = useState({});
  useEffect(() => filter === null ? undefined : store.sub(coll, filter, rows => setGot({ key, rows }), e => toast(`Could not load ${coll}: ${e.message}`)), [store, key, toast]);
  return got.key === key ? got.rows : null;
}

export default function App() {
  const [store, setStore] = useState(null), [user, setUser] = useState(undefined), [error, setError] = useState('');
  const [data, setData] = useState({}), [unit, setUnit] = useState('');
  const [message, setMessage] = useState(''), [undo, setUndo] = useState(null), timer = useRef();

  const toast = useCallback((t, back) => { setMessage(t); setUndo(() => back || null); clearTimeout(timer.current); timer.current = setTimeout(() => setMessage(''), back ? 6000 : 4000); }, []);
  const failed = useCallback(e => { console.error(e); toast('Not saved: ' + (e.code === 'permission-denied' ? 'this login is not allowed to do that, or the month is closed' : e.message)); }, [toast]);

  useEffect(() => {
    let stop, gone = false;
    openStore().then(s => { if (gone) return; setStore(s); stop = s.onUser(setUser); }).catch(e => { console.error(e); setError(e.message); });
    return () => { gone = true; stop?.(); };
  }, []);

  const role = user?.role || '', owner = role === 'owner';
  useEffect(() => {
    if (!store || !role) return;
    const stops = [...SHARED, ...(role === 'owner' ? OWNER : [])].map(c => store.sub(c, null, rows => setData(d => ({ ...d, [c]: rows })), e => toast(`Could not load ${c}: ${e.message}`)));
    return () => { stops.forEach(f => f()); setData({}); };
  }, [store, role, toast]);

  const app = useMemo(() => {
    const locks = new Set((data.locks || []).map(l => l.id)), batch = ops => store.batch(ops).catch(failed);
    return {
      store, user, owner, data, unit, setUnit, toast, failed, batch,
      cfg: { ...DEFAULTS, ...data.settings?.find(s => s.id === 'main') },
      find: (coll, id) => data[coll]?.find(x => x.id === id),
      isLocked: (staffId, date) => locks.has(`${date.slice(0, 7)}_${staffId}`),
      save: (coll, id, d) => batch([[coll, id, d]]),
      remove: (coll, id) => batch([[coll, id, null, 'delete']]),
      // With no internet, Firebase keeps the change on the device and sends it later, so nothing waits for it.
      saveAll: ops => { batch(ops); toast('Saved'); },
    };
  }, [store, user, owner, data, unit, toast, failed]);

  const signOut = () => navigator.onLine ? store.signOut().catch(e => toast(e.message)) : toast('Connect to the internet before signing out.');
  const loaded = SHARED.every(c => data[c]) && (!owner || OWNER.every(c => data[c]));

  if (error) return <main><p className="warn">The app could not start: {error}</p></main>;
  if (user === undefined) return <main><p>Opening…</p></main>;
  return (
    <Ctx.Provider value={app}>
      <header>
        <h1>P-ROLL</h1>
        {isTrial ? (
          <label className="row nowrap">View as
            <select id="role" value={role} onChange={e => store.setRole(e.target.value)}><option value="owner">Owner</option><option value="staff">Manager</option></select>
          </label>
        ) : user && <button className="link" onClick={signOut}>Sign out</button>}
      </header>
      {!user ? <main><Login /></main> : !role ? <main><NoAccess user={user} /></main> : loaded ? <Shell key={role} /> : <main><p>Loading…</p></main>}
      <div id="toast" role="status" className={message ? 'on' : ''}>{message}{message && undo && <button onClick={() => { setMessage(''); undo(); }}>Undo</button>}</div>
    </Ctx.Provider>
  );
}

function NoAccess({ user }) {
  return (
    <div className="card"><h2>No access yet</h2>
      <p>You signed in as <b style={{ overflowWrap: 'anywhere' }}>{user.email}</b>, which is not on the list. Ask an owner to add this email in Settings, then open the app again.</p>
      <p>Wrong account? Tap Sign out and choose another one.</p>
      {user.error && <p className="warn">{user.error}</p>}
    </div>
  );
}
