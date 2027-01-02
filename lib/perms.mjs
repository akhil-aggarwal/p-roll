// What each role may do. Owners may do everything. The same names are checked in firestore.rules.
// The chart: one row each, with a tick for View, Edit and Delete.
export const ITEMS = [
  { key: 'att', name: 'Attendance and roasting', note: 'Edit marks times and kg. Delete clears an entry', ticks: ['view', 'edit', 'del'] },
  { key: 'pay', name: 'Payments', note: 'To give money, tick it below', ticks: ['view', 'edit', 'del'] },
  { key: 'staff', name: 'Staff details', note: 'Name, photo, phone, address, hours', ticks: ['view', 'edit', 'del'] },
  { key: 'esi', name: 'ESI number', ticks: ['view', 'edit', 'del'] },
  { key: 'ids', name: 'Aadhaar, PAN and bank details', hot: true, ticks: ['view', 'edit', 'del'] },
  { key: 'sal', name: 'Salary and balances', note: 'Edit sets the pay', hot: true, ticks: ['view', 'edit'] },
  { key: 'rates', name: 'Roasting rates', ticks: ['view', 'edit', 'del'] },
];
export const TICK = { view: 'View', edit: 'Edit', del: 'Delete' };
export const EXTRA = [
  { key: 'pay_add', name: 'Give money', note: 'The 80% limit still applies', needs: ['pay_view'] },
  { key: 'sheet', name: 'Download attendance sheet' },
  { key: 'fullDay', name: 'Allow full pay when late or short', needs: ['att_edit'] },
  { key: 'fixes', name: 'Approve attendance changes', note: 'Can also change locked entries directly', needs: ['att_view'], risk: 'This role can change any saved attendance without asking an owner.' },
  { key: 'offwork', name: 'Allow work on an off day', needs: ['att_view'] },
  { key: 'over', name: 'Approve payments over the limit', needs: ['pay_view', 'sal_view'], risk: 'This role can approve money above what a person has earned, including its own requests.' },
  { key: 'closing', name: 'Mark a month as paid, or open it again', needs: ['pay_view', 'sal_view'], risk: 'This role can close a month and open a closed one.' },
  { key: 'record', name: "See managers' record", needs: ['att_view'] },
  { key: 'settings', name: 'Change settings', risk: 'This role can change the limits, such as the 80% limit and the minutes before entries lock.' },
];
const NEEDS = {
  ...Object.fromEntries(ITEMS.flatMap(i => i.ticks.filter(t => t !== 'view').map(t => [`${i.key}_${t}`, [`${i.key}_view`]]))),
  ...Object.fromEntries(EXTRA.map(e => [e.key, e.needs || []])),
  esi_view: ['staff_view'], ids_view: ['staff_view'], sal_edit: ['sal_view', 'staff_edit'],
};
const RISK = {
  pay_edit: 'This role can change the amount of a saved payment. Owners will see each change under Alerts.', pay_del: 'This role can delete a saved payment. Owners will see each one under Alerts.',
  sal_edit: 'This role can set and change salaries.', ids_view: 'This role will see Aadhaar, PAN and bank numbers.', staff_del: 'This role can remove people who have no attendance or payments.',
};
export const KEYS = [...ITEMS.flatMap(i => i.ticks.map(t => `${i.key}_${t}`)), ...EXTRA.map(e => e.key)];
export const risk = key => RISK[key] || EXTRA.find(e => e.key === key)?.risk || '';
export const label = key => { const [a, b] = key.split('_'), i = ITEMS.find(x => x.key === a); return EXTRA.find(e => e.key === key)?.name || `${i.name}: ${TICK[b]}`; };

// A manager account starts with these.
export const MANAGER = { att_view: true, att_edit: true, pay_view: true, pay_add: true };
// The ticks that count for an account: those of its role.
export const permsOf = (account, role) => account?.roleId ? role?.perms || {} : MANAGER;

// `user` holds role ('owner' or 'staff') and perms, the ticks of its role.
export function can(user, key) { return user?.role === 'owner' || (user?.role === 'staff' && KEYS.includes(key) && user.perms?.[key] === true); }

// Changing one tick also fixes the ticks that depend on it.
export function withPerm(perms, key, value) {
  const next = { ...perms, [key]: value };
  if (value) for (const k of NEEDS[key] || []) { if (!next[k]) Object.assign(next, withPerm(next, k, true)); }
  else for (const k of KEYS) if (next[k] && NEEDS[k]?.includes(key)) Object.assign(next, withPerm(next, k, false));
  return next;
}

// Ticks from before roles existed, in the new form.
export function fromOld(p = {}) {
  const on = (k, first) => p[k] ?? first, out = {}, add = (...k) => k.forEach(x => { out[x] = true; });
  if (on('attendance', true)) add('att_view', 'att_edit'); if (on('payments', true)) add('pay_view', 'pay_add');
  if (on('sheet')) add('sheet'); if (on('fullDay')) add('fullDay'); if (on('staff')) add('staff_view', 'staff_edit'); if (on('ids')) add('ids_view', 'ids_edit');
  if (on('salary')) add('sal_view'); if (on('salary') && on('staff')) add('sal_edit'); if (on('rates')) add('rates_view', 'rates_edit');
  return out;
}
/* Gives every older manager account a role with the same ticks it has now. Returns the writes, or []. */
export function makeRoles(users, roles) {
  const jobs = [], same = (a, b) => KEYS.every(k => !!a[k] === !!b[k]), all = roles.map(r => ({ id: r.id, perms: r.perms || {} }));
  const add = (id, name, perms) => { all.push({ id, perms }); jobs.push(['roles', id, { name, perms }]); };
  const old = users.filter(u => u.role === 'staff' && !u.roleId), sets = old.map(u => fromOld(u.perms));
  if (!all.some(r => r.id === 'manager')) add('manager', 'Manager', sets.length && sets.every(s => same(s, sets[0])) ? sets[0] : MANAGER);
  old.forEach((u, i) => {
    let r = all.find(x => same(x.perms, sets[i]));
    if (!r) { add(`old-${u.id.replace(/[^a-z0-9]/g, '-')}`, u.name || u.id, sets[i]); r = all.at(-1); }
    jobs.push(['users', u.id, { roleId: r.id }, 'merge']);
  });
  return jobs;
}
