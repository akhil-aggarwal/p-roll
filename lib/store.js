import { sample } from './sample';
import { give, lastLock, position } from './ledger.mjs';
import { ymd } from './pay.mjs';
import { permsOf } from './perms.mjs';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
// The number inside the app ID, which notifications need.
const sender = firebaseConfig.appId?.split(':')[1], VAPID = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;

export const isTrial = !firebaseConfig.apiKey;

/* Both stores offer the same calls:
   onUser(cb)  signIn  signOut
   sub(collection, filter, cb, fail) -> stop    filter: null, [from, to] on date, or { field: value }
   get(collection, id)   range(collection, from, to)   all(collection)   first(collection): earliest date
   batch([[collection, id, data, 'merge' | 'delete' | undefined], ...]): all or nothing
   stamp(): the time of saving
   give(payment): a manager's payment, checked against the limit away from the manager's screen */
export async function openStore() { return isTrial ? trialStore() : liveStore(); }

async function liveStore() {
  const [A, U, F] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
  const app = A.initializeApp(firebaseConfig), auth = U.getAuth(app);
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  let mine = null, ofRole = null;
  const rows = s => s.docs.map(d => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id }));
  const online = () => { if (!navigator.onLine) throw Object.assign(new Error('Connect to the internet and try again.'), { code: 'unavailable' }); };
  // Notifications. The phone's address is kept in `devices`, which only the server reads.
  const post = async (path, body) => fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` }, body: JSON.stringify(body) });
  const KEY = 'p-roll-push', kept = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } }, keep = v => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch { /* storage off */ } };
  const messaging = async () => { const M = await import('firebase/messaging'); return { M, m: M.getMessaging(A.getApps().find(x => x.name === 'push') || A.initializeApp({ ...firebaseConfig, messagingSenderId: sender }, 'push')) }; };
  const push = {
    async state() {
      if (!VAPID) return 'setup';
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone ? 'home' : 'no';
      return Notification.permission === 'denied' ? 'blocked' : Notification.permission === 'granted' && kept() ? 'on' : 'ready';
    },
    async on() {
      if (await Notification.requestPermission() !== 'granted') throw new Error('notifications were not allowed on this device.');
      const { M, m } = await messaging(), token = await M.getToken(m, { vapidKey: VAPID, serviceWorkerRegistration: await navigator.serviceWorker.ready });
      const u = auth.currentUser, id = `${u.uid}_${token.slice(-24).replace(/[^A-Za-z0-9]/g, '')}`, old = kept();
      if (old && old !== id) await F.deleteDoc(F.doc(db, 'devices', old)).catch(() => {});
      await F.setDoc(F.doc(db, 'devices', id), { uid: u.uid, email: u.email.toLowerCase(), token, at: new Date().toISOString() }); keep(id);
    },
    async off() {
      const id = kept(); if (!id) return; keep('');
      await F.deleteDoc(F.doc(db, 'devices', id)); const { M, m } = await messaging(); await M.deleteToken(m).catch(() => {});
    },
  };
  return {
    push,
    // Asks the server to tell the approvers. It does so once for each request.
    notify: async (kind, id) => { try { await post('/api/notify', { kind, id }); } catch (e) { console.error('Notification:', e); } },
    // Follows the person's own entry and role, so a new tick or a removed account counts at once.
    onUser(cb) {
      const off = U.onAuthStateChanged(auth, u => {
        mine?.(); mine = null; ofRole?.(); ofRole = null; let following = '';
        if (!u) return cb(null);
        const base = { uid: u.uid, email: u.email, name: u.displayName || u.email, role: '', perms: {} };
        mine = F.onSnapshot(F.doc(db, 'users', (u.email || '').toLowerCase()), { includeMetadataChanges: true }, d => {
          if (!d.exists()) { if (!d.metadata.fromCache || !navigator.onLine) cb(base); return; }
          const x = d.data(), all = { ...base, name: x.name || base.name, role: x.role || '' };
          if (x.role !== 'staff' || !x.roleId) { ofRole?.(); ofRole = null; following = ''; return cb({ ...all, perms: permsOf(x, null) }); }
          if (following === x.roleId + all.name) return;
          ofRole?.(); following = x.roleId + all.name;
          ofRole = F.onSnapshot(F.doc(db, 'roles', x.roleId), { includeMetadataChanges: true }, r => { if (r.exists() || !r.metadata.fromCache || !navigator.onLine) cb({ ...all, perms: permsOf(x, r.data()) }); }, e => cb({ ...base, error: e.message }));
        }, e => cb({ ...base, error: e.message }));
      });
      return () => { mine?.(); ofRole?.(); off(); };
    },
    // Always asks which Google account to use, since phones often hold more than one.
    signIn: () => { const g = new U.GoogleAuthProvider(); g.setCustomParameters({ prompt: 'select_account' }); return U.signInWithPopup(auth, g); },
    // Signing out also wipes the copy kept on this device, since it can hold ID and bank details.
    signOut: async () => {
      await F.waitForPendingWrites(db); await push.off().catch(() => {}); mine?.(); mine = null; ofRole?.(); ofRole = null; await U.signOut(auth); await F.terminate(db);
      try { await F.clearIndexedDbPersistence(db); } finally { location.reload(); }
    },
    // Straight from the server, so a sheet is never made from a half-loaded copy.
    range: async (coll, a, b) => {
      online(); await F.waitForPendingWrites(db);
      return rows(await F.getDocsFromServer(F.query(F.collection(db, coll), F.where('date', '>=', a), F.where('date', '<=', b))));
    },
    all: async coll => { online(); await F.waitForPendingWrites(db); return rows(await F.getDocsFromServer(F.collection(db, coll))); },
    first: async coll => rows(await F.getDocs(F.query(F.collection(db, coll), F.orderBy('date'), F.limit(1))))[0]?.date || '',
    get: async (coll, id) => { const d = await F.getDoc(F.doc(db, coll, id)); return d.exists() ? d.data() : null; },
    sub(coll, filter, cb, fail) {
      const where = Array.isArray(filter) ? [F.where('date', '>=', filter[0]), F.where('date', '<=', filter[1])] : Object.entries(filter || {}).map(([k, v]) => F.where(k, '==', v));
      return F.onSnapshot(F.query(F.collection(db, coll), ...where), s => cb(rows(s)), fail);
    },
    // The database's own clock, so changing the phone's clock does not help.
    stamp: () => F.serverTimestamp(),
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
      const r = await post('/api/payment', body);
      const x = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(x.message || 'The payment was not saved. Please try again.');
      return x;
    },
  };
}

function trialStore() {
  const KEY = 'bansal-attendance-trial-4', OLD = 'bansal-attendance-trial-3';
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
    if (user?.role === 'staff' && ops.some(o => o[0] === 'roles' || o[0] === 'users')) setRole('staff');
  };
  const people = { owner: { uid: 'trial-owner', email: 'owner1@example.com', name: 'Owner', role: 'owner' }, staff: { uid: 'trial-manager', email: 'factory@example.com', name: 'Factory Manager', role: 'staff' } };
  const setRole = r => { const u = db.users?.[people[r].email]; user = { ...people[r], perms: permsOf(u, db.roles?.[u?.roleId]) }; userCb(user); };
  return {
    notify: async () => {},
    onUser: cb => { userCb = cb; setRole('owner'); },
    setRole,
    reset: () => { db = sample(); tell(new Set(subs.map(s => s.coll))); },
    signOut: async () => {},
    range: async (coll, a, b) => list(coll, [a, b]),
    all: async coll => list(coll),
    first: async coll => list(coll).map(r => r.date).sort()[0] || '',
    get: async (coll, id) => structuredClone(db[coll]?.[id] || null),
    sub(coll, filter, cb) { const s = { coll, filter, cb }; subs.push(s); cb(list(coll, filter)); return () => { subs = subs.filter(x => x !== s); }; },
    stamp: () => Date.now(),
    batch,
    // In the live app this runs on the server (app/api/payment).
    async give(body) {
      const id = body.staffId, mine = c => list(c, { staffId: id }), today = ymd(new Date()), cfg = db.settings?.main || {};
      const pos = position({ staff: db.staff[id], terms: db.pay[id]?.terms, records: mine('attendance'), rates: Object.fromEntries(list('itemRates').map(x => [x.id, x.rates])), offPay: Object.fromEntries(mine('offpay').map(x => [x.ym, x.days])), payments: mine('payments'), lock: lastLock(list('locks'), id), opening: db.opening?.[id]?.balance || 0, start: list('attendance').map(r => r.date).sort()[0], today, cfg });
      const { writes, ...answer } = give({ body, staff: db.staff[id], pos, cfg, user, now: new Date().toISOString(), today });
      if (writes.length) await batch(writes);
      return answer;
    },
  };
}
