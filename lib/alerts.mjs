// Things managers must finish: days nobody marked, missing out times and missing roasting work.
import { addDays, employedOn, isMixed, isWorking, weeklyOff } from './pay.mjs';

export function dayTodo({ staff, records, date, locked = () => false, allowed = () => false }) {
  const of = Object.fromEntries((records || []).filter(r => r.date === date).map(r => [r.staffId, r])), out = { unmarked: [], noOut: [], noWork: [] };
  for (const s of staff) {
    if (!employedOn(s, date) || locked(s.id, date)) continue;
    const r = of[s.id];
    if (!r?.status) { if (!weeklyOff(s, date) || allowed(s.id, date)) out.unmarked.push(s); continue; }
    if (!isWorking(r.status)) continue;
    if (isMixed(r) && !r.spells?.length) out.noWork.push(s);
    else if (!r.in || !r.out) out.noOut.push(s);
    else if (r.status === 'C' && !r.work?.length && !r.none) out.noWork.push(s);
  }
  return out;
}
/* Unmarked days are shown from the next day. For today, missing out times and work are shown from the reminder time. */
export function attendanceAlerts({ staff, records, from, today, now, remindAt, locked, allowed }) {
  const list = [];
  for (let date = today; date >= from; date = addDays(date, -1)) {
    const t = dayTodo({ staff, records, date, locked, allowed }), past = date < today;
    if (past && t.unmarked.length) list.push({ kind: 'unmarked', date, people: t.unmarked });
    if ((past || now >= remindAt) && t.noOut.length) list.push({ kind: 'noOut', date, people: t.noOut });
    if ((past || now >= remindAt) && t.noWork.length) list.push({ kind: 'noWork', date, people: t.noWork });
  }
  return list;
}
