import test from 'node:test';
import assert from 'node:assert/strict';
import { monthPay, hours, at, changeFrom, monthDates, spellProblem, weeklyOff } from '../lib/pay.mjs';

const staff = { joined: '2026-01-01', hoursHist: [{ from: '2026-01-01', start: '09:00', end: '19:00' }] };
const rates = { p: [{ from: '2026-01-01', rate: 8 }, { from: '2026-11-15', rate: 9 }] };
const term = o => [{ from: '2026-01-01', rate: 0, ...o }];
const run = (terms, records, o = {}) => monthPay({ staff, terms, records, rates, ym: '2026-11', ...o });
const kg = n => [{ item: 'p', kg: n }];

const twelve = { joined: '2026-01-01', hoursHist: [{ from: '2026-01-01', start: '07:00', end: '19:00' }] }, ten = [{ from: '2026-01-01', rate: 10 }];
const mixed = (o = {}, type = 'monthly', rate = 18000) => monthPay({ staff: twelve, terms: [{ from: '2026-01-01', type, rate, offs: 2 }], rates: { p: ten }, ym: '2026-11', settings: { divisor: 30, needTimes: true }, records: [{ date: '2026-11-02', status: 'P', in: '07:00', out: '17:00', work: kg(60), spells: [{ from: '09:00', to: '14:00' }], ...o }] });
test('factory and roasting on one day: 5 hours x 50 + 60 kg x 10 = 850', () => {
  const p = mixed(), d = p.days[0]; assert.equal(p.gross, 850); assert.equal(d.factoryHours, 5); assert.equal(d.hourRate, 50); assert.equal(p.present, 1);
  assert.equal(mixed({ spells: [{ from: '09:00', to: '11:00' }, { from: '12:00', to: '15:00' }] }).gross, 850);
  assert.equal(mixed({}, 'daily', 600).gross, 850); assert.equal(mixed({}, 'hourly', 50).gross, 850);
  // Factory pay stops at one day's pay; roasting has no limit.
  assert.equal(mixed({ in: '05:00', out: '21:00', spells: [{ from: '09:00', to: '10:00' }], work: kg(200) }).gross, 2600);
  // Came late or very short: still by the hour.
  assert.equal(mixed({ status: 'H', auto: 'late', in: '12:00', out: '17:00', spells: [{ from: '13:00', to: '17:00' }] }).gross, 650);
  // Without the roasting times the day waits.
  const w = mixed({ spells: [] }); assert.equal(w.gross, 0); assert.equal(w.hold, 1); assert.equal(w.days[0].noSpell, true);
});
test('roasting times must fit between In and Out', () => {
  const p = (spells, o = {}) => !spellProblem({ in: '07:00', out: '17:00', spells, ...o }), x = (from, to) => ({ from, to });
  assert.ok(p([x('07:00', '17:00')])); assert.ok(!p([x('06:00', '09:00')])); assert.ok(!p([x('15:00', '18:00')])); assert.ok(!p([x('10:00', '09:00')])); assert.ok(!p([]));
  assert.ok(!p([x('09:00', '11:00'), x('10:00', '12:00')])); assert.ok(p([x('23:00', '02:00')], { in: '20:00', out: '06:00' })); assert.ok(p([x('09:00', '14:00')], { out: '' }));
});
test('contract only is full rate, for any pay type', () => {
  const r = [{ date: '2026-11-02', status: 'C', work: kg(100) }];
  for (const type of ['daily', 'contract', 'hourly', 'monthly']) assert.equal(run(term({ type, rate: 500 }), r).net, 800, type);
});
test('contract person marked present without a daily wage still gets full rate', () =>
  assert.equal(run(term({ type: 'contract' }), [{ date: '2026-11-02', status: 'P', work: kg(100) }]).net, 800));
test('item rate change keeps old days; person rate wins', () => {
  const r = [{ date: '2026-11-14', status: 'C', work: kg(10) }, { date: '2026-11-15', status: 'C', work: kg(10) }];
  assert.equal(run(term({ type: 'contract' }), r).net, 170);
  assert.equal(run(term({ type: 'contract', itemRates: { p: 10 } }), r).net, 200);
});
test('half day is half wage', () => assert.equal(run(term({ type: 'daily', rate: 500 }), [{ date: '2026-11-02', status: 'H' }]).net, 250));
test('hourly, night shift, missing out time', () => {
  assert.equal(hours('09:00', '18:30'), 9.5); assert.equal(hours('20:00', '06:00'), 10);
  const p = run(term({ type: 'hourly', rate: 60 }), [{ date: '2026-11-02', status: 'P', in: '09:00', out: '18:30' }, { date: '2026-11-03', status: 'P', in: '09:00' }]);
  assert.equal(p.net, 570); assert.equal(p.issues.length, 1);
});
const month = f => monthDates('2026-11').map((date, i) => ({ date, status: f(i) }));
test('monthly: agreed offs paid, extra cut', () => {
  const t = term({ type: 'monthly', rate: 15000, offs: 2 });
  assert.equal(run(t, month(() => 'P')).net, 15000);
  assert.equal(run(t, month(i => i < 2 ? 'O' : 'P')).net, 15000);
  assert.equal(run(t, month(i => i < 3 ? 'A' : 'P')).net, 14500);
  assert.equal(run(t, month(i => i < 3 ? 'A' : 'P'), { settings: { divisor: 25 } }).net, 14400);
  assert.equal(run(t, month(i => i < 2 ? 'O' : i === 2 ? 'H' : 'P')).net, 14750);
  assert.equal(run(t, month(() => 'A')).net, 1000);
});
test('monthly joined mid-month is prorated', () => {
  const p = monthPay({ staff: { joined: '2026-11-16' }, terms: [{ from: '2026-11-16', type: 'monthly', rate: 15000, offs: 2 }], records: month(() => 'P').slice(15), rates, ym: '2026-11' });
  assert.equal(p.net, 7500); assert.equal(p.unmarked, 0);
});
test('salary change mid-month and advances', () => {
  const t = changeFrom(term({ type: 'daily', rate: 500 }), { from: '2026-11-10', type: 'daily', rate: 600 });
  assert.equal(run(t, [{ date: '2026-11-09', status: 'P' }, { date: '2026-11-10', status: 'P' }], { advances: [{ amount: 300 }] }).net, 800);
  assert.equal(at(t, '2026-11-09').rate, 500);
});

test('salaried with 2 offs: worked offs are paid extra only when an owner agrees', () => {
  const t = term({ type: 'monthly', rate: 18000, offs: 2 }), r = (n, o = {}) => run(t, month(i => i < n ? 'O' : 'P'), { settings: { divisor: 30, today: '2026-12-01' }, ...o });
  assert.equal(r(0).gross, 18000); assert.equal(r(0).askOffs, 2); assert.equal(r(0, { offPay: { '2026-11': 2 } }).gross, 19200); assert.equal(r(1, { offPay: { '2026-11': 2 } }).gross, 18600);
  assert.equal(r(0, { offPay: { '2026-11': 0 } }).gross, 18000); assert.equal(r(0, { offPay: { '2026-11': 0 } }).askOffs, 0); assert.equal(r(2).askOffs, 0); assert.equal(r(4, { offPay: { '2026-11': 2 } }).gross, 16800);
  // Nothing is asked while the month is running.
  assert.equal(r(0, { settings: { divisor: 30, today: '2026-11-20' } }).askOffs, 0);
});
test('fixed weekly off (Monday)', () => {
  const s = { joined: '2026-01-01', offHist: [{ from: '2026-11-05', day: 1 }] }, mon = ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30'];
  assert.equal(weeklyOff(s, '2026-11-02'), false); assert.equal(weeklyOff(s, '2026-11-09'), true); assert.equal(weeklyOff(s, '2026-11-10'), false);
  const go = f => monthPay({ staff: s, terms: term({ type: 'monthly', rate: 15000, offs: 0 }), records: monthDates('2026-11').map(date => ({ date, in: '09:00', out: '18:00', ...f(date) })).filter(r => r.status), rates, ym: '2026-11', settings: { divisor: 30, today: '2026-12-01', needTimes: true } });
  const p = go(d => ({ status: mon.includes(d) ? '' : 'P' })); assert.equal(p.gross, 15000); assert.equal(p.off, 4); assert.equal(p.unmarked, 0); assert.equal(p.askOffs, 0);
  assert.equal(go(d => ({ status: mon.slice(1).includes(d) ? '' : 'P' })).gross, 15500);
  // Worked Monday instead of Wednesday: no change in pay.
  assert.equal(go(d => ({ status: mon.slice(1).includes(d) ? '' : d === '2026-11-11' ? 'O' : 'P' })).gross, 15000);
  assert.equal(go(d => ({ status: mon.includes(d) || d === '2026-11-11' ? 'A' : 'P' })).gross, 14500);
});
