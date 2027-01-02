import test from 'node:test';
import assert from 'node:assert/strict';
import { monthDates } from '../lib/pay.mjs';
import { handleNotify } from '../lib/server/notify.mjs';
import { handlePayment, todayInIndia } from '../lib/server/payment.mjs';

// A small stand-in for the database, with only the calls the server uses.
function fake(data) {
  const snap = (c, id) => ({ id, exists: !!data[c]?.[id], data: () => data[c]?.[id] });
  const q = (c, tests = [], order, max) => ({ _: 'q', where: (f, _o, v) => q(c, [...tests, [f, v]], order, max), orderBy: f => q(c, tests, f, max), limit: n => q(c, tests, order, n), doc: id => ({ _: 'd', c, id }),
    run: () => { let k = Object.keys(data[c] || {}).filter(id => tests.every(([f, v]) => data[c][id][f] === v)); if (order) k.sort((a, b) => data[c][a][order] < data[c][b][order] ? -1 : 1); return { docs: k.slice(0, max || 1e9).map(id => snap(c, id)) }; } });
  let wrote = false; const read = r => { assert.equal(wrote, false, 'reads must come before writes'); return r._ === 'd' ? snap(r.c, r.id) : r.run(); };
  return { data, collection: c => q(c), runTransaction: async f => { wrote = false; return f({ get: async r => read(r), getAll: async (...r) => r.map(read), set: (r, v) => { wrote = true; (data[r.c] ||= {})[r.id] = v; }, delete: r => { wrote = true; delete data[r.c]?.[r.id]; } }); } };
}
const db = () => fake({ users: { 'm@gmail.com': { role: 'staff', name: 'Factory Manager' }, 'x@gmail.com': { role: '' } }, staff: { s: { name: 'A', joined: '2026-01-01' } }, pay: { s: { terms: [{ from: '2026-01-01', type: 'daily', rate: 500 }] } },
  attendance: Object.fromEntries(monthDates('2026-12').slice(0, 20).map(date => [`${date}_s`, { date, staffId: 's', status: 'P', in: '09:00', out: '18:00' }])), payments: { old: { staffId: 's', amount: 7500, date: '2026-12-10', settled: '' }, done: { staffId: 's', amount: 9000, date: '2026-11-10', settled: '2026-11' } } });
const go = (d, o, uid = 'm') => handlePayment({ db: d, uid, email: uid && `${uid.toUpperCase()}@gmail.com`, today: '2026-12-20', now: 'n', body: { staffId: 's', date: '2026-12-20', key: 'abcdefgh1', ...o } });

test('server: earned 10000, taken 7500', async () => {
  const d = db();
  assert.deepEqual(await go(d, { amount: 500 }), { code: 200, answer: { status: 'saved' } }); assert.equal(d.data.payments.abcdefgh1.byName, 'Factory Manager');
  await go(d, { amount: 500 }); assert.equal(Object.keys(d.data.payments).length, 3);
  assert.deepEqual((await go(d, { amount: 100, key: 'abcdefgh2' })).answer, { status: 'reason' }); assert.equal(d.data.payments.abcdefgh2, undefined);
  await go(d, { amount: 100, key: 'abcdefgh2', reason: 'Medicine' }); assert.equal(d.data.warnings.abcdefgh2.overBy, 100);
  assert.deepEqual((await go(d, { amount: 5000, key: 'abcdefgh3', reason: 'Wedding', sure: true })).answer, { status: 'requested' }); assert.equal(d.data.requests.abcdefgh3.state, 'waiting'); assert.equal(d.data.payments.abcdefgh3, undefined);
});
test('server: refuses strangers and bad entries', async () => {
  assert.equal((await go(db(), { amount: 5 }, 'x')).code, 403); assert.equal((await go(db(), { amount: 5 }, 'nobody')).code, 403); assert.equal((await go(db(), { amount: 5 }, '')).code, 403);
  for (const o of [{ amount: -1 }, { amount: 5, staffId: 'zz' }, { amount: 5, staffId: '../users' }, { amount: 5, date: '2026-12-21' }, { amount: 5, key: 'A/b' }]) assert.equal((await go(db(), o)).code, 400);
});
test('the day is counted in India', () => assert.equal(todayInIndia(new Date('2026-12-26T19:00:00Z')), '2026-12-27'));

test('server: a role without Give money is refused', async () => {
  const d = db(); d.data.users['m@gmail.com'].roleId = 'r'; d.data.roles = { r: { perms: { pay_view: true } } }; assert.equal((await go(d, { amount: 5 })).code, 403);
  d.data.roles.r.perms.pay_add = true; assert.equal((await go(d, { amount: 5 })).code, 200); d.data.users['m@gmail.com'].roleId = 'gone'; assert.equal((await go(d, { amount: 5, key: 'abcdefgh9' })).code, 403);
});
test('notifications go once, to everyone who can approve', async () => {
  const d = db(), got = []; Object.assign(d.data.users, { 'o@gmail.com': { role: 'owner' }, 'h@gmail.com': { role: 'staff', roleId: 'head' } }); d.data.roles = { head: { perms: { fixes: true } } };
  d.data.devices = { a: { uid: 'o', email: 'o@gmail.com', token: 'T1' }, b: { uid: 'h', email: 'h@gmail.com', token: 'T2' }, c: { uid: 'm', email: 'm@gmail.com', token: 'T3' } };
  d.data.fixes = { f1: { by: 'm', byName: 'Manager', staffId: 's', date: '2026-12-19', reason: 'Wrong', state: 'waiting' } }; d.data.offwork = { w1: { by: 'm', byName: 'Manager', staffId: 's', date: '2026-12-20', reason: 'x', state: 'waiting' } };
  const say = (kind, id, uid = 'm', dead = []) => handleNotify({ db: d, uid, body: { kind, id }, send: async (t, m) => { got.push([t, m]); return dead; } });
  assert.equal((await say('fixes', 'f1', 'someone')).sent, 0); assert.equal((await say('fixes', 'f1')).sent, 2); assert.deepEqual(got[0][0], ['T1', 'T2']); assert.match(got[0][1].body, /Manager asks to change A, 19 Dec/);
  assert.equal((await say('fixes', 'f1')).sent, 0); await say('offwork', 'w1', 'm', ['T1']); assert.deepEqual(got[1][0], ['T1']); assert.equal(d.data.devices.a, undefined);
  for (const b of ['users', 'constructor']) assert.equal((await say(b, 'm')).code, 400); assert.equal((await say('fixes', '../x')).code, 400);
});
