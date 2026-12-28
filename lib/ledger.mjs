// Money earned, money taken and month closing. Used by the screens, the trial and the server.
import { monthDates, monthPay } from './pay.mjs';
import { rulesOn } from './rules.mjs';

export const ymOf = d => d.slice(0, 7);
export const nextMonth = ym => { const [y, m] = ym.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; };
export const prevMonth = ym => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };

export const lastLock = (locks, staffId) => (locks || []).filter(l => l.staffId === staffId).map(l => l.ym).sort().at(-1) || '';
// The oldest month that is not yet paid and closed.
export function openMonth({ staff, lock, start, today }) {
  if (lock) return nextMonth(lock);
  const from = [ymOf(start || today), ymOf(staff.joined || today)].sort().at(-1);
  return from > ymOf(today) ? ymOf(today) : from;
}

/* Where a person stands today. `opening` is what the last closed month left over: below zero means extra was taken.
   Payments fill the oldest unpaid month first, so money taken on 5 January is cut from December until December is closed. */
export function position({ staff, terms, records, rates, offPay, payments, lock, opening = 0, start, today, cfg }) {
  const open = (payments || []).filter(p => !p.settled).sort((a, b) => a.date + (a.at || '') < b.date + (b.at || '') ? -1 : 1).map(p => ({ ...p, rest: Number(p.amount) || 0 }));
  const months = []; let carry = opening, earned = opening;
  const yesterday = (() => { const [y, m, d] = today.split('-').map(Number), x = new Date(Date.UTC(y, m - 1, d - 1)); return x.toISOString().slice(0, 10); })();
  for (let ym = openMonth({ staff, lock, start, today }); ym <= ymOf(today); ym = nextMonth(ym)) {
    const last = monthDates(ym).at(-1);
    const p = monthPay({ staff, terms, records: (records || []).filter(r => ymOf(r.date) === ym), rates: rates || {}, offPay, ym, settings: { divisor: rulesOn(cfg, last).divisor, today: yesterday, start, needTimes: true, minMins: d => rulesOn(cfg, d).minMins } });
    const due = carry + p.gross, used = []; let left = due;
    for (const q of open) {
      if (left <= 0) break;
      if (!q.rest) continue;
      const u = Math.min(q.rest, left); q.rest -= u; left -= u; used.push({ id: q.id, date: q.date, amount: q.amount, used: u, note: q.note || '', reason: q.reason || '', byName: q.byName || '', kind: q.kind || '' });
    }
    months.push({ ym, p, opening: carry, due, taken: used.reduce((n, x) => n + x.used, 0), left, payments: used });
    earned += p.gross; carry = Math.min(0, left);
  }
  const paid = open.reduce((n, p) => n + (Number(p.amount) || 0), 0);
  // Money beyond everything earned so far. It will be cut from the next month.
  const extra = open.reduce((n, p) => n + p.rest, 0);
  if (months.length) months.at(-1).extra = extra;
  // Earlier days a manager still has to finish: a missing time, or missing roasting work.
  const pending = months.flatMap(m => m.p.days.filter(d => (d.hold || d.noWork) && d.date < today).map(d => ({ date: d.date, kind: d.hold && !d.noSpell ? 'time' : 'work' })));
  return { months, opening, earned, paid, balance: earned - paid, extra, pending };
}

/* Up to the limit a payment is fine. Above it, but not above earnings, it needs a reason.
   Above earnings only an owner may give it. */
export function level(pos, amount, keepPct) {
  const after = pos.paid + amount;
  if (after > pos.earned) return 'beyond';
  return after > pos.earned * (100 - keepPct) / 100 + 1e-6 ? 'over' : 'ok';
}

const problem = message => ({ status: 'bad', message, writes: [] });
/* Decides what happens to a payment someone enters. Returns what to tell them and what to save, never the balance. */
export function give({ body, staff, pos, cfg, user, now, today }) {
  const amount = Number(body.amount), { key, date, staffId } = body, note = String(body.note || '').trim().slice(0, 200), reason = String(body.reason || '').trim().slice(0, 300);
  if (!staff) return problem('This person was not found.');
  if (!Number.isInteger(amount) || amount < 1 || amount > 500000) return problem('Enter an amount in whole rupees.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || date > today) return problem('Choose today or an earlier date.');
  if (!/^[a-z0-9]{8,40}$/.test(key || '')) return problem('Please close this and try again.');
  const wait = user.role !== 'owner' && pos.pending?.[0];
  if (wait) return problem(`First fill the missing ${wait.kind === 'time' ? 'time' : 'roasting work'} of ${staff.name} for ${wait.date.split('-').reverse().join('-')}. It is under Must finish in Attendance.`);
  const keepPct = rulesOn(cfg, today).keepPct, kind = level(pos, amount, keepPct), owner = user.role === 'owner';
  if (kind !== 'ok' && !reason && !(owner && body.sure)) return { status: kind === 'over' ? 'reason' : 'approval', writes: [] };
  const who = { by: user.uid, byName: user.name || user.email || '', at: now }, base = { staffId, amount, date, note, reason, ...who };
  if (kind === 'beyond' && !owner) return { status: 'requested', writes: [['requests', key, { ...base, state: 'waiting' }]] };
  const writes = [['payments', key, { ...base, kind: 'advance', settled: '' }]];
  if (kind === 'over' && !owner) writes.push(['warnings', key, { ...base, earned: pos.earned, paidBefore: pos.paid, keepPct, overBy: Math.round(pos.paid + amount - pos.earned * (100 - keepPct) / 100), checked: false }]);
  return { status: 'saved', writes };
}

export const closeProblem = (pos, today) => {
  const m = pos.months[0];
  if (!m) return 'There is no open month.';
  if (m.ym >= ymOf(today)) return 'This month is not over yet.';
  if (m.p.unmarked) return `${m.p.unmarked} days are not marked. Mark them first.`;
  if (m.p.hold || m.p.noWork) return `${m.p.hold + m.p.noWork} days are not finished by the manager (time or roasting missing).`;
  if (m.p.askOffs) return `First decide the pay for ${m.p.askOffs} unused ${m.p.askOffs === 1 ? 'off' : 'offs'}.`;
  return '';
};
// Closes the oldest open month: records the final payment, keeps the slip as it was and locks the attendance.
export function closeMonth({ staffId, pos, user, now, today, key }) {
  const why = closeProblem(pos, today); if (why) throw new Error(why);
  const m = pos.months[0], who = { by: user.uid, byName: user.name || user.email || '', at: now }, id = `${m.ym}_${staffId}`;
  const final = Math.max(0, m.left), rest = m.payments.reduce((n, x) => n + x.amount - x.used, 0), balance = Math.min(0, m.left) - rest;
  const paid = final ? { staffId, amount: final, date: today, note: 'Final payment', reason: '', ...who, kind: 'final', settled: m.ym } : null;
  return {
    writes: [
      ['locks', id, { ym: m.ym, staffId, ...who }],
      ['slips', id, { ...m, staffId, final, finalDate: final ? today : '', balance, ...who, payments: [...m.payments, ...(paid ? [{ id: key, date: today, amount: final, used: final, note: 'Final payment', reason: '', byName: who.byName, kind: 'final' }] : [])] }],
      ['opening', staffId, { ym: m.ym, balance }],
      ...(paid ? [['payments', key, paid]] : []),
    ],
    settle: m.payments.map(x => x.id), ym: m.ym, final,
  };
}
