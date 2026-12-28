import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { can, PERMS, withPerm } from '../lib/perms.mjs';

test('managers start with attendance and payments only', () => {
  assert.deepEqual(PERMS.filter(p => can({ role: 'staff' }, p.key)).map(p => p.key), ['attendance', 'payments']);
  assert.ok(PERMS.every(p => can({ role: 'owner', perms: { salary: false } }, p.key))); assert.ok(PERMS.every(p => !can({ role: '' }, p.key) && !can(null, p.key)));
  assert.equal(can({ role: 'staff', perms: { attendance: false } }, 'attendance'), false); assert.equal(can({ role: 'staff', perms: { owner: true } }, 'owner'), false);
});
test('ID details go with adding staff', () => {
  const u = { role: 'staff' }, a = withPerm(u, 'ids', true); assert.equal(a.staff, true); assert.equal(withPerm({ role: 'staff', perms: a }, 'staff', false).ids, false);
});
test('the database rules use the same names', () => {
  const used = [...readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8').matchAll(/can\('(\w+)'\)/g)].map(m => m[1]);
  assert.ok(used.length > 10); used.forEach(k => assert.ok(PERMS.some(p => p.key === k), k));
});
