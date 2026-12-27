import test from 'node:test';
import assert from 'node:assert/strict';
import { monthPay, hours, at, changeFrom, monthDates } from '../lib/pay.mjs';

const staff = { joined: '2026-01-01', hoursHist: [{ from: '2026-01-01', start: '09:00', end: '19:00' }] };
const rates = { p: [{ from: '2026-01-01', rate: 8 }, { from: '2026-11-15', rate: 9 }] };
const term = o => [{ from: '2026-01-01', share: 50, rate: 0, ...o }];
const run = (terms, records, o = {}) => monthPay({ staff, terms, records, rates, ym: '2026-11', ...o });
const kg = n => [{ item: 'p', kg: n }];

test('mixed day: 500 + 100kg x 8 x half = 900', () => {
  const r = [{ date: '2026-11-02', status: 'P', work: kg(100) }];
  assert.equal(run(term({ type: 'daily', rate: 500 }), r).net, 900);
  assert.equal(run(term({ type: 'daily', rate: 500, share: 75 }), r).net, 1100);
  assert.equal(run(term({ type: 'daily', rate: 500 }), r, { shares: { '2026-11': 75 } }).net, 1100);
  assert.equal(run(term({ type: 'daily', rate: 500 }), r, { shares: { '2026-11': 75, '2026-11-02': 100 } }).net, 1300);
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
test('hourly with missing time does not turn mixed kg into full rate', () =>
  assert.equal(run(term({ type: 'hourly', rate: 60 }), [{ date: '2026-11-02', status: 'P', work: kg(100) }]).net, 400));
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
