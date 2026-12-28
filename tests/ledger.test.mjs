import test from 'node:test';
import assert from 'node:assert/strict';
import { monthDates } from '../lib/pay.mjs';
import { closeMonth, closeProblem, give, level, position } from '../lib/ledger.mjs';
import { altered, judge, RULES, rulesOn } from '../lib/rules.mjs';
import { attendanceAlerts } from '../lib/alerts.mjs';

const plan = { start: '09:00', end: '17:00' }, staff = { id: 's', name: 'A', joined: '2026-01-01', hoursHist: [{ from: '2026-01-01', ...plan }] };
const daily = [{ from: '2026-01-01', type: 'daily', rate: 600 }], salary = offs => [{ from: '2026-01-01', type: 'monthly', rate: 15000, offs }];
const marks = (ym, f, upTo = '9999') => monthDates(ym).filter(d => d <= upTo).map((date, i) => ({ date, staffId: 's', status: f(i), ...(['P', 'H', 'C'].includes(f(i)) ? { in: '09:00', out: '17:00' } : {}) }));
const pay = (amount, date, id = date + amount) => ({ id, amount, date, settled: '' });
const pos = o => position({ staff, terms: daily, records: [], payments: [], start: '2026-12-01', today: '2026-12-31', ...o });
const manager = { uid: 'm', name: 'Factory Manager', role: 'staff' }, boss = { uid: 'o', name: 'Owner', role: 'owner' };
const ask = (p, amount, o = {}, user = manager) => give({ body: { staffId: 's', amount, date: '2026-12-31', key: 'abcdefgh1', ...o }, staff, pos: p, user, now: 'now', today: '2026-12-31' });

test('salary ÷ 30 for each off beyond the agreed ones', () => {
  const one = (offs, n) => pos({ terms: salary(offs), records: marks('2026-12', i => i < n ? 'O' : 'P') }).months[0].p.gross;
  assert.equal(one(4, 4), 15000); assert.equal(one(4, 5), 14500); assert.equal(one(2, 5), 13500); assert.equal(one(4, 2), 15000);
});
test('December stays first until it is closed', () => {
  const records = [...marks('2026-12', () => 'P'), ...marks('2027-01', () => 'P', '2027-01-05')];
  const p = pos({ today: '2027-01-05', records, payments: [pay(15100, '2026-12-20'), pay(500, '2027-01-05')] });
  assert.equal(p.months[0].due, 18600); assert.equal(p.months[0].left, 3000); assert.equal(p.months[1].taken, 0); assert.equal(p.months[1].left, 3000); assert.equal(p.balance, 6000);
  const c = closeMonth({ staffId: 's', pos: p, user: boss, now: 'n', today: '2027-01-05', key: 'f' });
  assert.equal(c.final, 3000); assert.equal(c.settle.length, 2); assert.equal(c.writes.find(w => w[0] === 'opening')[2].balance, 0);
  const next = pos({ today: '2027-01-05', records, lock: '2026-12', payments: [] }); assert.equal(next.months.length, 1); assert.equal(next.balance, 3000);
});
test('extra taken is cut from the next month', () => {
  const records = [...marks('2026-12', i => i < 10 ? 'P' : 'A'), ...marks('2027-01', () => 'P', '2027-01-05')], payments = [pay(7000, '2026-12-20')];
  const p = pos({ today: '2027-01-05', records, payments });
  assert.equal(p.months[0].left, 0); assert.equal(p.months[1].taken, 1000); assert.equal(p.months[1].left, 2000);
  const c = closeMonth({ staffId: 's', pos: p, user: boss, now: 'n', today: '2027-01-05', key: 'f' });
  assert.equal(c.final, 0); const opening = c.writes.find(w => w[0] === 'opening')[2].balance; assert.equal(opening, -1000);
  const next = pos({ today: '2027-01-05', records, lock: '2026-12', opening, payments: payments.map(x => ({ ...x, settled: '2026-12' })) });
  assert.equal(next.balance, 2000); assert.equal(next.months[0].left, 2000);
});
test('a month closes only when it is over and fully marked', () => {
  assert.match(closeProblem(pos({ records: marks('2026-12', () => 'P') }), '2026-12-31'), /not over/);
  assert.match(closeProblem(pos({ today: '2027-01-03', records: marks('2026-12', i => i === 3 ? '' : 'P') }), '2027-01-03'), /1 days/);
});
test('80% and 100% levels', () => {
  const p = { earned: 10000, paid: 7500 };
  assert.equal(level(p, 500, 20), 'ok'); assert.equal(level(p, 501, 20), 'over'); assert.equal(level(p, 2500, 20), 'over'); assert.equal(level(p, 2501, 20), 'beyond');
});
test('a manager: free, then reason, then owner approval', () => {
  const p = { earned: 10000, paid: 7500 };
  assert.equal(ask(p, 500).status, 'saved');
  assert.deepEqual(ask(p, 1000), { status: 'reason', writes: [] });
  const w = ask(p, 1000, { reason: 'Hospital' }); assert.deepEqual(w.writes.map(x => x[0]), ['payments', 'warnings']); assert.equal(w.writes[1][2].overBy, 500);
  assert.equal(ask(p, 3000).status, 'approval');
  assert.deepEqual(ask(p, 3000, { reason: 'x' }).writes.map(x => x[0]), ['requests']);
  assert.equal(JSON.stringify(w.writes[0]).includes('earned'), false);
});
test('an owner can go over after confirming, with no warning to himself', () => {
  assert.equal(ask({ earned: 0, paid: 0 }, 500, {}, boss).status, 'approval');
  assert.deepEqual(ask({ earned: 0, paid: 0 }, 500, { sure: true }, boss).writes.map(x => x[0]), ['payments']);
  assert.equal(ask({ earned: 0, paid: 0 }, 500, { sure: true }).status, 'approval');
});
test('bad entries are refused', () => { for (const o of [{ amount: -5 }, { amount: 1.5 }, { amount: 'x' }, { date: '2027-01-01' }, { key: '../x' }]) assert.equal(ask({ earned: 9e9, paid: 0 }, 5, o).status, 'bad'); });
test('two hours late is a half day', () => {
  const j = (t, o = {}, s = staff, rule = RULES) => { const x = judge(s, { status: '', in: t, ...o }, rule, plan); return x.status + x.auto; };
  assert.equal(j('10:59'), 'P'); assert.equal(j('11:00'), 'Hlate'); assert.equal(j('08:00'), 'P');
  assert.equal(j('09:00', { status: 'H', auto: 'late' }), 'P'); assert.equal(j('12:00', { status: 'P', auto: 'ok' }), 'Pok'); assert.equal(j('09:00', { status: 'H' }), 'H');
  assert.equal(j('12:00', {}, { ...staff, lateRule: false }), 'P'); assert.equal(j('12:00', {}, { ...staff, mark: 'C' }), 'C');
  assert.equal(j('09:00', { out: '14:00' }), 'P'); assert.equal(j('09:00', { out: '15:00' }, staff, { ...RULES, earlyMins: 120 }), 'Hearly');
  assert.equal(judge(staff, { status: '', in: '22:10' }, RULES, { start: '20:00', end: '06:00' }).status, 'H');
});
test('changed limits apply from their date', () => {
  const cfg = { rulesHist: [{ from: '2000-01-01', ...RULES }, { from: '2026-12-10', ...RULES, lateMins: 60 }] };
  assert.equal(rulesOn(cfg, '2026-12-09').lateMins, 120); assert.equal(rulesOn(cfg, '2026-12-10').lateMins, 60); assert.equal(rulesOn({}, '2026-12-10').keepPct, 20);
});
test('old values are kept only when something written is changed', () => {
  assert.equal(altered({ status: 'P', in: '09:00', out: '', work: [] }, { status: 'P', in: '09:00', out: '17:00', work: [] }), false);
  assert.equal(altered({ status: 'P', in: '09:00' }, { status: 'P', in: '08:00' }), true); assert.equal(altered(undefined, { status: 'P' }), false);
});
test('reminders', () => {
  const c = { id: 'c', name: 'C', mark: 'C', joined: '2026-01-01' }, records = [{ date: '2026-12-26', staffId: 's', status: 'P', in: '09:00', out: '' }, { date: '2026-12-26', staffId: 'c', status: 'C', in: '07:00', out: '19:00', work: [] }, { date: '2026-12-27', staffId: 's', status: 'P', in: '09:00', out: '' }];
  const a = now => attendanceAlerts({ staff: [staff, c], records, from: '2026-12-25', today: '2026-12-27', now, remindAt: '20:00' }).map(x => x.kind + x.date.slice(8) + x.people.length);
  assert.deepEqual(a('19:59'), ['noOut261', 'noWork261', 'unmarked252']); assert.deepEqual(a('20:00'), ['noOut271', 'noOut261', 'noWork261', 'unmarked252']);
});

test('under two hours: no pay for daily and salaried, hourly unchanged', () => {
  const one = (terms, r, o = {}) => pos({ terms, records: [{ date: '2026-12-01', staffId: 's', status: 'P', auto: '', work: [], ...r }], ...o }).months[0].p;
  assert.equal(one(daily, { in: '09:00', out: '10:59' }).gross, 0); assert.equal(one(daily, { in: '09:00', out: '11:00' }).gross, 600); assert.equal(one(daily, { in: '09:00', out: '10:00', status: 'H' }).gross, 0);
  assert.equal(one(daily, { in: '09:00' }).gross, 0); assert.equal(one(daily, { in: '09:00', out: '10:00', auto: 'paid' }).gross, 600); assert.equal(one(daily, { in: '09:00', out: '10:00', auto: 'ok' }).gross, 0);
  assert.equal(one([{ from: '2026-01-01', type: 'hourly', rate: 60 }], { in: '09:00', out: '10:00' }).gross, 60);
  assert.equal(one(daily, { in: '09:00', out: '10:00' }, { cfg: { rulesHist: [{ from: '2000-01-01', ...RULES, minMins: 0 }] } }).gross, 600);
  // With roasting, factory work is paid by the hour: 8 kg-rupees x 100 + half an hour of 600 / 8.
  assert.equal(one(daily, { in: '09:00', out: '10:00', work: [{ item: 'p', kg: 100 }], spells: [{ from: '09:00', to: '09:30' }] }, { rates: { p: [{ from: '2026-01-01', rate: 8 }] } }).gross, 838);
  // Salaried: it uses one full off, and is cut at salary / 30 when the offs are finished.
  const m = offs => pos({ today: '2026-12-31', terms: salary(offs), records: marks('2026-12', () => 'P').map((r, i) => i ? r : { ...r, in: '09:00', out: '10:00' }) }).months[0].p;
  assert.equal(m(4).gross, 15000); assert.equal(m(0).gross, 14500); assert.equal(m(0).short, 1); assert.equal(m(0).present, 30);
});

test('missing out time: on hold, blocks the manager and the month', () => {
  const records = marks('2026-12', () => 'P').map((r, i) => i === 4 ? { ...r, out: '' } : r), p = pos({ today: '2027-01-03', records: [...records, ...marks('2027-01', () => 'P', '2027-01-02')] });
  assert.equal(p.months[0].p.gross, 600 * 30); assert.equal(p.months[0].p.hold, 1); assert.deepEqual(p.pending, [{ date: '2026-12-05', kind: 'time' }]); assert.match(closeProblem(p, '2027-01-03'), /not finished/);
  assert.match(ask(p, 100).message, /05-12-2026/); assert.equal(ask(p, 100, {}, boss).status, 'saved');
  const s = pos({ terms: salary(0), records }).months[0].p; assert.equal(s.deduction, 0); assert.equal(s.gross, Math.round(15000 / 31 * 30));
  // Today's open day is not a fault yet.
  assert.deepEqual(pos({ today: '2026-12-05', records: records.slice(0, 5) }).pending, []);
});
test('contract day without kg must be finished, or marked as no roasting', () => {
  const day = o => pos({ terms: [{ from: '2026-01-01', type: 'contract', rate: 0 }], records: [{ date: '2026-12-01', staffId: 's', status: 'C', in: '09:00', out: '17:00', work: [], ...o }] }).pending;
  assert.equal(day({}).length, 1); assert.equal(day({ none: true }).length, 0); assert.equal(day({ work: [{ item: 'p', kg: 5 }] }).length, 0);
});

test('a month waits for the decision on unused offs', () => {
  const o = { today: '2027-01-03', terms: salary(2), records: marks('2026-12', () => 'P') };
  assert.match(closeProblem(pos(o), '2027-01-03'), /2 unused offs/); assert.equal(closeProblem(pos({ ...o, offPay: { '2026-12': 0 } }), '2027-01-03'), ''); assert.equal(pos({ ...o, offPay: { '2026-12': 2 } }).months[0].p.gross, 16000);
});
test('weekly off: not listed as unmarked until an owner allows work', () => {
  const s = { ...staff, offHist: [{ from: '2026-01-01', day: 0 }] }, a = allowed => attendanceAlerts({ staff: [s], records: [], from: '2026-12-27', today: '2026-12-28', now: '09:00', remindAt: '20:00', allowed });
  assert.equal(a().length, 0); assert.equal(a(() => true).length, 1);
});
test('late becomes hourly once roasting is entered', () => {
  const r = { status: 'H', auto: 'late', in: '12:00', out: '17:00', work: [{ item: 'p', kg: 5 }], spells: [{ from: '13:00', to: '14:00' }] };
  assert.deepEqual(judge(staff, r, RULES, plan), { status: 'P', auto: '' }); assert.equal(judge(staff, { ...r, work: [] }, RULES, plan).auto, 'late');
});
