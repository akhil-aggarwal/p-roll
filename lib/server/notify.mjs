// Tells the people who can approve something that a request is waiting.
import { can, permsOf } from '../perms.mjs';

const WHAT = {
  fixes: { tick: 'fixes', title: 'Attendance change to approve', text: (r, n) => `${r.byName} asks to change ${n}, ${day(r.date)}. Reason: ${r.reason}` },
  offwork: { tick: 'offwork', title: 'Work on an off day', text: (r, n) => `${r.byName} asks if ${n} may work on ${day(r.date)}. Reason: ${r.reason}` },
  requests: { tick: 'over', title: 'Payment to approve', text: (r, n) => `${r.byName} asks to give money to ${n}. Open P-ROLL to see the amount.` },
};
const day = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/* Only the person who made the request can set it off, and only once. `send(tokens, message)` returns the tokens that no longer work. */
export async function handleNotify({ db, send, uid, body, now = new Date().toISOString() }) {
  const w = Object.hasOwn(WHAT, body?.kind) && WHAT[body.kind];
  if (!w || typeof body.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(body.id)) return { code: 400, sent: 0 };
  const C = n => db.collection(n), ref = C(body.kind).doc(body.id);
  const job = await db.runTransaction(async t => {
    const doc = await t.get(ref), r = doc.data();
    if (!doc.exists || r.by !== uid || r.state !== 'waiting' || r.told) return null;
    const [users, roles, devices, staff] = await Promise.all([t.get(C('users')), t.get(C('roles')), t.get(C('devices')), t.get(C('staff').doc(r.staffId))]);
    const role = Object.fromEntries(roles.docs.map(d => [d.id, d.data()]));
    const to = new Set(users.docs.filter(d => { const u = d.data(); return can({ role: u.role, perms: permsOf(u, role[u.roleId]) }, w.tick); }).map(d => d.id));
    t.set(ref, { ...r, told: now });
    return { tokens: devices.docs.map(d => d.data()).filter(d => d.uid !== uid && to.has(d.email)).map(d => d.token), title: w.title, text: w.text(r, staff.data()?.name || 'a worker') };
  });
  if (!job?.tokens.length) return { code: 200, sent: 0 };
  const dead = await send(job.tokens, { title: job.title, body: job.text.slice(0, 180), url: '/?go=alerts' });
  if (dead.length) await db.runTransaction(async t => { const list = await t.get(C('devices')); list.docs.filter(d => dead.includes(d.data().token)).forEach(d => t.delete(C('devices').doc(d.id))); });
  return { code: 200, sent: job.tokens.length - dead.length };
}
