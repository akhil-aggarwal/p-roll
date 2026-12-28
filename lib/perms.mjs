// What each manager account may do. Owners may do everything. The same names are checked in firestore.rules.
export const PERMS = [
  { key: 'attendance', name: 'Mark attendance and roasting', on: true },
  { key: 'payments', name: 'Give money and see payments', on: true },
  { key: 'sheet', name: 'Download attendance sheet' },
  { key: 'fullDay', name: 'Allow full pay when late or short' },
  { key: 'staff', name: 'Add and edit staff', note: 'Name, photo, phone, address, working hours' },
  { key: 'ids', name: 'Aadhaar, PAN and bank details', note: 'Sensitive', needs: 'staff' },
  { key: 'salary', name: 'See salaries and balances', note: 'Sensitive. With "Add and edit staff", can also set pay' },
  { key: 'rates', name: 'Change roasting rates', note: 'Sensitive' },
];
export function can(user, key) {
  if (user?.role === 'owner') return true;
  if (user?.role !== 'staff') return false;
  const p = PERMS.find(x => x.key === key);
  return !!p && (user.perms?.[key] ?? !!p.on);
}
// Changing one tick also fixes any tick that depends on it.
export function withPerm(user, key, value) {
  const next = Object.fromEntries(PERMS.map(p => [p.key, can(user, p.key)])); next[key] = value;
  for (const p of PERMS) if (p.needs) { if (p.key === key && value) next[p.needs] = true; if (p.needs === key && !value) next[p.key] = false; }
  return next;
}
