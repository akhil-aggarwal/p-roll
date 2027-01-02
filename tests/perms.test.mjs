import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { can, fromOld, KEYS, makeRoles, MANAGER, permsOf, withPerm } from '../lib/perms.mjs';

const on = p => KEYS.filter(k => p[k]).sort();
test('managers start with attendance and payments only', () => {
  const u = { role: 'staff', perms: permsOf({}, null) };
  assert.deepEqual(KEYS.filter(k => can(u, k)), ['att_view', 'att_edit', 'pay_view', 'pay_add']);
  assert.ok(KEYS.every(k => can({ role: 'owner', perms: {} }, k))); assert.ok(KEYS.every(k => !can({ role: '', perms: u.perms }, k) && !can(null, k)));
  assert.equal(can({ role: 'staff', perms: { owner: true } }, 'owner'), false); assert.deepEqual(permsOf({ roleId: 'gone' }, undefined), {});
});
test('ticks that depend on each other', () => {
  assert.deepEqual(on(withPerm({}, 'ids_edit', true)), ['ids_edit', 'ids_view', 'staff_view']);
  assert.deepEqual(on(withPerm({}, 'sal_edit', true)), ['sal_edit', 'sal_view', 'staff_edit', 'staff_view']);
  const all = Object.fromEntries(KEYS.map(k => [k, true])), less = withPerm(all, 'staff_view', false);
  for (const k of ['staff_edit', 'staff_del', 'esi_view', 'esi_edit', 'ids_del', 'sal_edit']) assert.equal(less[k], false, k); assert.equal(less.sal_view, true);
  assert.equal(withPerm(all, 'pay_view', false).closing, false);
});
test('older manager accounts keep exactly what they have', () => {
  assert.deepEqual(on(fromOld({})), on(MANAGER)); assert.deepEqual(on(fromOld({ attendance: false, staff: true, ids: true })), ['ids_edit', 'ids_view', 'pay_add', 'pay_view', 'staff_edit', 'staff_view']);
  const jobs = makeRoles([{ id: 'o@x.com', role: 'owner' }, { id: 'a@x.com', role: 'staff', name: 'A', perms: {} }, { id: 'b.c@x.com', role: 'staff', name: 'B', perms: { staff: true } }], []);
  assert.deepEqual(jobs.map(j => j.slice(0, 2)), [['roles', 'manager'], ['users', 'a@x.com'], ['roles', 'old-b-c-x-com'], ['users', 'b.c@x.com']]); assert.equal(jobs[3][2].roleId, 'old-b-c-x-com');
  const two = makeRoles([{ id: 'a', role: 'staff', perms: { sheet: true } }, { id: 'b', role: 'staff', perms: { sheet: true } }], []); assert.equal(two.length, 3); assert.equal(two[0][2].perms.sheet, true);
  assert.deepEqual(makeRoles([{ id: 'a', role: 'staff', roleId: 'manager' }], [{ id: 'manager', perms: {} }]), []);
});
test('the database rules use the same names', () => {
  const used = new Set([...readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8').matchAll(/can\('(\w+)'\)/g)].map(m => m[1]));
  used.forEach(k => assert.ok(KEYS.includes(k), k)); assert.deepEqual(KEYS.filter(k => !used.has(k)), ['pay_add']); // checked on the server
});
