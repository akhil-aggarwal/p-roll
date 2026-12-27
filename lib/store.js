import { sample } from './sample';
import { give, lastLock, position } from './ledger.mjs';
import { ymd } from './pay.mjs';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const isTrial = !firebaseConfig.apiKey;

/* Both stores offer the same calls:
   onUser(cb)  signIn  signOut
   sub(collection, filter, cb, fail) -> stop    filter: null, [from, to] on date, or { field: value }
   get(collection, id)   range(collection, from, to)   first(collection): earliest date
   batch([[collection, id, data, 'merge' | 'delete' | undefined], ...]): all or nothing
   give(payment): a manager's payment, checked against the limit away from the manager's screen */
export async function openStore() { return isTrial ? trialStore() : liveStore(); }

async function liveStore() {
  const [A, U, F] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
  const app = A.initializeApp(firebaseConfig), auth = U.getAuth(app);
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  const rows = s => s.docs.map(d => ({ ...d.data(), id: d.id }));
  const online = () => { if (!navigator.onLine) throw Object.assign(new Error('Connect to the internet and try again.'), { code: 'unavailable' }); };
  return {
    onUser: cb => U.onAuthStateChanged(auth, async u => {
      if (!u) return cb(null);
      try {
        const d = await F.getDoc(F.doc(db, 'users', (u.email || '').toLowerCase())), x = d.exists() ? d.data() : {};
        cb({ uid: u.uid, email: u.email, name: x.name || u.displayName || u.email, role: x.role || '' });
      } catch (e) { cb({ uid: u.uid, email: u.email, role: '', error: e.message }); }
    }),
    // Always asks which Google account to use, since phones often hold more than one.
    signIn: () => { const g = new U.GoogleAuthProvider(); g.setCustomParameters({ prompt: 'select_account' }); return U.signInWithPopup(auth, g); },
    // Signing out also wipes the copy kept on this device, since it can hold ID and bank details.
    signOut: async () => {
      await F.waitForPendingWrites(db); await U.signOut(auth); await F.terminate(db);
      try { await F.clearIndexedDbPersistence(db); } finally { location.reload(); }
    },
    // Straight from the server, so a sheet is never made from a half-loaded copy.
    range: async (coll, a, b) => {
      online(); await F.waitForPendingWrites(db);
      return rows(await F.getDocsFromServer(F.query(F.collection(db, coll), F.where('date', '>=', a), F.where('date', '<=', b))));
    },
    first: async coll => rows(await F.getDocs(F.query(F.collection(db, coll), F.orderBy('date'), F.limit(1))))[0]?.date || '',
    get: async (coll, id) => { const d = await F.getDoc(F.doc(db, coll, id)); return d.exists() ? d.data() : null; },
    sub(coll, filter, cb, fail) {
      const where = Array.isArray(filter) ? [F.where('date', '>=', filter[0]), F.where('date', '<=', filter[1])] : Object.entries(filter || {}).map(([k, v]) => F.where(k, '==', v));
      return F.onSnapshot(F.query(F.collection(db, coll), ...where), s => cb(rows(s)), fail);
    },
    batch(ops) {
      const b = F.writeBatch(db);
      for (const [coll, id, data, how] of ops) {
        const ref = F.doc(db, coll, id);
        if (how === 'delete') b.delete(ref); else { const { id: _, ...d } = data; how === 'merge' ? b.set(ref, d, { merge: true }) : b.set(ref, d); }
      }
      return b.commit();
    },
    async give(body) {
      online(); await F.waitForPendingWrites(db);
      const r = await fetch('/api/payment', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` }, body: JSON.stringify(body) });
      const x = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(x.message || 'The payment was not saved. Please try again.');
      return x;
    },
  };
}

function trialStore() {
  const KEY = 'bansal-attendance-trial-2', OLD = 'bansal-attendance-trial-1';
  let db, userCb, user, subs = [];
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  db = read(KEY);
  if (!db) {
    db = sample();
    // People added in an earlier trial are kept.
    const old = read(OLD);
    for (const id of Object.keys(old?.staff || {})) if (!/^s[0-7]$/.test(id)) for (const c of ['staff', 'pay', 'private']) if (old[c]?.[id]) (db[c] ||= {})[id] = old[c][id];
  }
  db.users ||= sample().users;
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* storage off: keep in memory */ } };
  const list = (coll, f) => Object.entries(db[coll] || {}).map(([id, d]) => ({ ...structuredClone(d), id })).filter(d => !f || (Array.isArray(f) ? d.date >= f[0] && d.date <= f[1] : Object.entries(f).every(([k, v]) => d[k] === v)));
  const tell = colls => { keep(); subs.filter(s => colls.has(s.coll)).forEach(s => s.cb(list(s.coll, s.filter))); };
  const batch = async ops => {
    for (const [coll, id, data, how] of ops) {
      if (how === 'delete') { delete db[coll]?.[id]; continue; }
      const { id: _, ...d } = structuredClone(data); (db[coll] ||= {})[id] = how === 'merge' ? { ...db[coll][id], ...d } : d;
    }
    tell(new Set(ops.map(o => o[0])));
  };
  const people = { owner: { uid: 'trial-owner', email: 'owner1@example.com', name: 'Owner', role: 'owner' }, staff: { uid: 'trial-manager', email: 'factory@example.com', name: 'Factory Manager', role: 'staff' } };
  const setRole = r => { user = people[r]; userCb(user); };
  return {
    onUser: cb => { userCb = cb; setRole('owner'); },
    setRole,
    reset: () => { db = sample(); tell(new Set(subs.map(s => s.coll))); },
    signOut: async () => {},
    range: async (coll, a, b) => list(coll, [a, b]),
    first: async coll => list(coll).map(r => r.date).sort()[0] || '',
    get: async (coll, id) => structuredClone(db[coll]?.[id] || null),
    sub(coll, filter, cb) { const s = { coll, filter, cb }; subs.push(s); cb(list(coll, filter)); return () => { subs = subs.filter(x => x !== s); }; },
    batch,
    // In the live app this runs on the server (app/api/payment).
    async give(body) {
      const id = body.staffId, mine = c => list(c, { staffId: id }), today = ymd(new Date()), cfg = db.settings?.main || {};
      const pos = position({ staff: db.staff[id], terms: db.pay[id]?.terms, records: mine('attendance'), rates: Object.fromEntries(list('itemRates').map(x => [x.id, x.rates])), shares: Object.fromEntries(mine('shares').map(x => [x.key, x.pct])), payments: mine('payments'), lock: lastLock(list('locks'), id), opening: db.opening?.[id]?.balance || 0, start: list('attendance').map(r => r.date).sort()[0], today, cfg });
      const { writes, ...answer } = give({ body, staff: db.staff[id], pos, cfg, user, now: new Date().toISOString(), today });
      if (writes.length) await batch(writes);
      return answer;
    },
  };
}
