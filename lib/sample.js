import { ymd, monthDates, addDays, weeklyOff } from './pay.mjs';
import { closeMonth, position, prevMonth } from './ledger.mjs';
import { MANAGER } from './perms.mjs';
import { RULES } from './rules.mjs';

// Made-up staff, rates and payments, only for the trial.
export function sample() {
  const today = ymd(new Date()), thisMonth = today.slice(0, 7), before = prevMonth(thisMonth), start = before + '-01', yesterday = addDays(today, -1);
  const db = { staff: {}, pay: {}, items: {}, itemRates: {}, attendance: {}, payments: {}, warnings: {}, requests: {}, locks: {}, slips: {}, opening: {}, history: {}, remarks: {}, offpay: {}, offwork: {}, fixes: {}, private: {},
    users: { 'owner1@example.com': { name: 'Owner 1', role: 'owner' }, 'owner2@example.com': { name: 'Owner 2', role: 'owner' }, 'owner3@example.com': { name: 'Owner 3', role: 'owner' }, 'factory@example.com': { name: 'Factory Manager', role: 'staff', roleId: 'manager' }, 'accounts@example.com': { name: 'Accounts Manager', role: 'staff', roleId: 'manager' } },
    roles: { manager: { name: 'Manager', perms: MANAGER } }, permlog: {}, paylog: {}, esi: {}, contacts: {},
    settings: { main: { shifts: 1, units: ['Balkala', 'Greenland'], groups: ['Admin', 'Bansal Group', 'BG Group', 'Contract'], rulesHist: [{ from: '2000-01-01', ...RULES }] } } };
  [['Roasted chana', 8], ['Moong', 9], ['Soyabean', 8], ['Jowar flakes', 5], ['Ragi flakes', 4], ['Bajra', 3], ['Quinoa', 4]].forEach(([name, rate], i) => {
    db.items['i' + i] = { name, active: true }; db.itemRates['i' + i] = { rates: [{ from: start, rate }] };
  });
  [['Ramesh', 0, 'Bansal Group', 'daily', 500, '09:00', '19:00', 1], ['Sukhdev', 0, 'Contract', 'contract', 0, '07:00', '19:00', 1], ['Gurpreet', 1, 'Bansal Group', 'hourly', 60, '09:00', '18:00', 0],
   ['Meena', 1, 'Admin', 'monthly', 15000, '09:00', '17:00', 0, 0, new Date().getDay()], ['Balwinder', 0, 'Bansal Group', 'monthly', 18000, '07:00', '19:00', 1, 2], ['Suresh', 1, 'BG Group', 'daily', 550, '09:00', '19:00', 1],
   ['Harjit', 0, 'Bansal Group', 'hourly', 70, '09:00', '19:00', 0], ['Kamla', 1, 'BG Group', 'daily', 450, '09:00', '18:00', 1]].forEach(([name, u, group, type, rate, s, e, roasts, offs = 0, offDay = -1], i) => {
    const id = 's' + i;
    db.staff[id] = { name, unit: ['Balkala', 'Greenland'][u], group, sno: '', mark: type === 'contract' ? 'C' : 'P', lateRule: type === 'daily' || type === 'monthly', shift: 1, joined: start, left: '', roasts: !!roasts, hoursHist: [{ from: start, start: s, end: e }], offDay, offHist: offDay < 0 ? [] : [{ from: start, day: offDay }] };
    db.pay[id] = { terms: [{ from: start, type, rate, offs, itemRates: {} }] };
    [...monthDates(before), ...monthDates(thisMonth)].filter(d => d < today).forEach((date, n) => {
      if (weeklyOff(db.staff[id], date)) return;
      const k = (n * 7 + i * 5) % 23;
      let status = k === 3 ? 'A' : k === 11 ? 'O' : k === 17 ? 'H' : 'P', work = [], spells = [];
      if (type === 'contract' && status !== 'A' && status !== 'O') status = 'C';
      if (status === 'C' || (roasts && status === 'P' && n % 4 === 0)) work = [{ item: 'i' + (n + i) % 7, kg: type === 'contract' ? 90 + n % 5 * 10 : 60 }];
      if (status === 'P' && work.length) spells = [{ from: '10:00', to: '15:00' }];
      const on = status !== 'A' && status !== 'O', r = { date, staffId: id, status, auto: '', in: on ? s : '', out: on ? (status === 'H' ? '13:00' : e) : '', work, spells, inBy: on ? 'trial-manager' : '', inName: on ? 'Factory Manager' : '', inDay: on ? date : '', by: 'trial-manager', byName: 'Factory Manager', at: date + 'T04:00:00Z' };
      // Yesterday has loose ends, to show the reminders.
      if (date === yesterday && date >= thisMonth) {
        if (i === 7) return;
        if (i === 6) Object.assign(r, { status: 'P', in: s, out: '' });
        if (i === 1) Object.assign(r, { status: 'C', in: s, out: e, work: [] });
      }
      db.attendance[`${date}_${id}`] = r;
    });
  });
  const mgr = { by: 'trial-manager', byName: 'Factory Manager' }, boss = { uid: 'trial-owner', name: 'Owner' };
  let n = 0; const paid = (i, date, amount, note = '') => { if (date <= today) db.payments['sample' + n++] = { staffId: 's' + i, amount, date, note, reason: '', ...mgr, at: date + 'T11:00:00Z', kind: 'advance', settled: '' }; };
  const rows = c => Object.entries(db[c]).map(([id, d]) => ({ ...d, id }));
  const where = i => position({ staff: { ...db.staff['s' + i], id: 's' + i }, terms: db.pay['s' + i].terms, records: rows('attendance').filter(r => r.staffId === 's' + i), rates: Object.fromEntries(rows('itemRates').map(x => [x.id, x.rates])), offPay: Object.fromEntries(rows('offpay').filter(x => x.staffId === 's' + i).map(x => [x.ym, x.days])), payments: rows('payments').filter(p => p.staffId === 's' + i), lock: db.locks[`${before}_s${i}`] ? before : '', opening: db.opening['s' + i]?.balance || 0, start, today, cfg: db.settings.main });
  paid(0, before + '-15', 3000, 'Festival'); paid(4, before + '-20', 5000);
  // After the 10th, last month is already paid and closed, as in real life.
  if (Number(today.slice(8)) > 10) for (let i = 0; i < 8; i++) {
    const on = thisMonth + '-08', ask = where(i).months[0].p.askOffs;
    if (ask) db.offpay[`${before}_s${i}`] = { ym: before, staffId: 's' + i, days: ask, by: boss.uid, byName: boss.name, at: on + 'T11:55:00Z' };
    const c = closeMonth({ staffId: 's' + i, pos: where(i), user: boss, now: on + 'T12:00:00Z', today: on, key: 'final' + i });
    c.writes.forEach(([coll, id, d]) => { db[coll][id] = d; }); c.settle.forEach(id => { db.payments[id].settled = c.ym; });
  }
  // One person takes money almost every day.
  monthDates(thisMonth).filter(d => d < today && Number(d.slice(8)) % 2).forEach((d, k) => paid(6, d, k % 3 ? 500 : 1000));
  paid(0, thisMonth + '-12', 2000, 'Medicine'); paid(3, thisMonth + '-05', 4000);
  paid(5, thisMonth + '-16', 4000); paid(5, thisMonth + '-21', 3000, 'Phone recharge and ration');
  // One payment over the limit, and one request waiting for an owner.
  const over = (i, share, key) => { const p = where(i); return { p, amount: Math.max(100, Math.round((p.earned * share - p.paid) / 100) * 100), key }; };
  if (Number(today.slice(8)) > 3) {
    const w = over(5, .9, 'samplewarn1'), day = yesterday, at = day + 'T12:10:00Z', reason = 'School fees due today';
    db.payments[w.key] = { staffId: 's5', amount: w.amount, date: day, note: '', reason, ...mgr, at, kind: 'advance', settled: '' };
    db.warnings[w.key] = { staffId: 's5', amount: w.amount, date: day, note: '', reason, ...mgr, at, earned: w.p.earned, paidBefore: w.p.paid, keepPct: 20, overBy: Math.round(w.p.paid + w.amount - w.p.earned * .8), checked: false };
    const q = over(6, 1.05, 'samplereq01');
    db.requests[q.key] = { staffId: 's6', amount: q.amount, date: today, note: '', reason: 'Family wedding next week', ...mgr, at: today + 'T03:30:00Z', state: 'waiting' };
  }
  return db;
}
