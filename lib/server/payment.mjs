// Reads what is needed to check a payment, decides, and saves, all in one transaction.
import { monthDates } from '../pay.mjs';
import { can, permsOf } from '../perms.mjs';
import { give, lastLock, nextMonth, openMonth, position, ymOf } from '../ledger.mjs';

const IST = { timeZone: 'Asia/Kolkata' };
export const todayInIndia = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { ...IST, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

export async function handlePayment({ db, uid, email, body, today = todayInIndia(), now = new Date().toISOString() }) {
  const bad = message => ({ code: 400, answer: { message } });
  if (!body || typeof body.staffId !== 'string' || !/^[A-Za-z0-9_-]{1,60}$/.test(body.staffId)) return bad('This person was not found.');
  if (typeof body.key !== 'string' || !/^[a-z0-9]{8,40}$/.test(body.key)) return bad('Please close this and try again.');
  const id = body.staffId, C = n => db.collection(n), D = (n, x) => C(n).doc(x);
  return db.runTransaction(async t => {
    const u = email ? (await t.get(D('users', email.toLowerCase()))).data() : null;
    const role = u?.roleId ? (await t.get(D('roles', u.roleId))).data() : null;
    if (!can({ role: u?.role, perms: permsOf(u, role) }, 'pay_add')) return { code: 403, answer: { message: 'This login is not allowed to enter payments.' } };
    // The same tap sent twice is saved once.
    const [p0, r0] = await t.getAll(D('payments', body.key), D('requests', body.key));
    if (p0.exists) return { code: 200, answer: { status: 'saved' } };
    if (r0.exists) return { code: 200, answer: { status: 'requested' } };

    const rows = s => s.docs.map(d => ({ ...d.data(), id: d.id }));
    const [staffDoc, payDoc, setDoc, openDoc] = await t.getAll(D('staff', id), D('pay', id), D('settings', 'main'), D('opening', id));
    if (!staffDoc.exists) return bad('This person was not found.');
    const staff = { ...staffDoc.data(), id }, cfg = setDoc.data() || {};
    const [locks, offPay, payments, rates, first] = await Promise.all([
      t.get(C('locks').where('staffId', '==', id)), t.get(C('offpay').where('staffId', '==', id)),
      t.get(C('payments').where('staffId', '==', id).where('settled', '==', '')), t.get(C('itemRates')), t.get(C('attendance').orderBy('date').limit(1)),
    ]);
    const lock = lastLock(rows(locks), id), start = rows(first)[0]?.date || today, refs = [];
    for (let ym = openMonth({ staff, lock, start, today }); ym <= ymOf(today); ym = nextMonth(ym)) for (const d of monthDates(ym)) if (d <= today) refs.push(D('attendance', `${d}_${id}`));
    const records = refs.length ? (await t.getAll(...refs)).filter(d => d.exists).map(d => d.data()) : [];
    const pos = position({ staff, terms: payDoc.data()?.terms, records, rates: Object.fromEntries(rows(rates).map(x => [x.id, x.rates])), offPay: Object.fromEntries(rows(offPay).map(x => [x.ym, x.days])), payments: rows(payments), lock, opening: openDoc.data()?.balance || 0, start, today, cfg });

    const { writes, ...answer } = give({ body, staff, pos, cfg, user: { uid, name: u.name || email || '', role: u.role }, now, today });
    if (answer.status === 'bad') return bad(answer.message);
    for (const [coll, key, data] of writes) t.set(D(coll, key), data);
    return { code: 200, answer };
  });
}
