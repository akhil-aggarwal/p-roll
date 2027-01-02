import test from 'node:test';
import assert from 'node:assert/strict';
import { needsOwner, oddTime } from '../lib/locks.mjs';
import { altered, applyFix, RULES } from '../lib/rules.mjs';

const min = 60000, now = 1e12, E = { status: '', in: '', out: '', work: [], spells: [] }, ago = m => now - m * min;
const ask = (r, c, o = {}) => needsOwner({ ...E, ...r }, { ...E, ...r, ...c }, { now, lockMins: 5, ...o });
const kg = n => [{ item: 'a', kg: n }];
test('filling in what is missing never needs an owner', () => {
  assert.equal(ask({}, { status: 'P', in: '09:00' }), false);
  assert.equal(ask({ status: 'P', in: '09:00', lockIn: ago(500) }, { out: '18:00' }), false);
  assert.equal(ask({ status: 'P', in: '09:00', lockIn: ago(500) }, { out: '13:00', status: 'H' }), false);
  assert.equal(ask({ status: 'P', in: '08:00', out: '19:00', lockIn: ago(500), lockOut: ago(60) }, { work: kg(90), status: 'C' }), false);
  assert.equal(ask({ status: 'C', in: '08:00', work: kg(90), lockIn: ago(500), lockWork: ago(60) }, { work: [...kg(90), { item: 'b', kg: 5 }] }), false);
});
test('a saved entry can be corrected for 5 minutes, then an owner is needed', () => {
  const r = { status: 'P', in: '09:00', out: '07:00', lockOut: ago(4), lockIn: ago(600) };
  assert.equal(ask(r, { out: '19:00' }), false); assert.equal(ask({ ...r, lockOut: ago(6) }, { out: '19:00' }), true);
  assert.equal(ask(r, { in: '08:00' }), true); assert.equal(ask(r, { status: 'A', in: '', out: '' }), true); assert.equal(ask(r, { status: '', in: '', out: '' }), true);
  // Entries from before this rule have no time of saving, so they are locked.
  assert.equal(ask({ status: 'P', in: '09:00' }, { in: '08:00' }), true); assert.equal(ask(r, { out: '19:00' }, { lockMins: 0 }), true);
});
test('roasting kg locks too', () => {
  const r = { status: 'C', in: '08:00', out: '19:00', work: kg(90), lockIn: ago(600), lockOut: ago(60), lockWork: ago(3) };
  assert.equal(ask(r, { work: kg(120) }), false); assert.equal(ask({ ...r, lockWork: ago(9) }, { work: kg(120) }), true); assert.equal(ask({ ...r, lockWork: ago(9) }, { work: [] }), true);
});
test('AM and PM mix-ups', () => {
  const day = { start: '09:00', end: '18:00' }, o = (i, out, k, p = day) => oddTime(p, { in: i, out }, k);
  assert.deepEqual(o('08:00', '07:00'), { k: 'out', time: '07:00', fix: '19:00' }); assert.equal(o('06:00', '06:00').fix, '18:00'); assert.equal(o('09:25', '00:00').k, 'out');
  assert.equal(o('21:15', '').fix, '09:15'); assert.equal(o('00:00', '').fix, '12:00'); assert.equal(o('09:00', '18:00'), null); assert.equal(o('12:30', '14:00'), null); assert.equal(o('06:00', ''), null);
  assert.equal(o('20:00', '06:00', undefined, { start: '20:00', end: '06:00' }), null); assert.equal(o('08:00', '07:00', ['in']), null);
});
test('one more roasted item is not a change', () => {
  const a = { status: 'C', in: '08:00', out: '', work: kg(5), spells: [] };
  assert.equal(altered(a, { ...a, work: [...kg(5), { item: 'b', kg: 1 }] }), false); assert.equal(altered(a, { ...a, work: kg(6) }), true);
});
test('approving changes only what was asked', () => {
  const s = { mark: 'P' }, plan = { start: '09:00', end: '19:00' }, b = { status: 'P', auto: '', in: '09:15', out: '', work: [], spells: [], none: false }, go = (now, before, after) => applyFix(s, { ...b, ...now }, { ...b, ...before }, { ...b, ...after }, RULES, plan);
  const a = go({ out: '19:00' }, {}, { in: '08:00' }); assert.equal(a.in, '08:00'); assert.equal(a.out, '19:00');
  assert.equal(go({ in: '09:30' }, {}, { in: '08:00' }), null); assert.equal(go({ in: '12:00', status: 'H', auto: 'late' }, { in: '12:00', status: 'H', auto: 'late' }, { in: '09:00' }).status, 'P');
  assert.equal(go({ out: '19:00' }, {}, { status: 'A', in: '' }).status, 'A'); assert.equal(go({ out: '19:00' }, {}, { status: 'A', in: '' }).out, '');
  assert.equal(go({ status: '', in: '' }, { status: '', in: '' }, { in: '09:00' }).in, '09:00');
});
