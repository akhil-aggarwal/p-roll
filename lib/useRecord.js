'use client';
import { useEffect, useRef } from 'react';
import { useApp } from '@/components/App';
import { addDays, at, isMixed, isWorking, spellProblem } from './pay.mjs';
import { altered, isShort, judge, rulesOn } from './rules.mjs';
import { ms, needsOwner, oddTime, PARTS } from './locks.mjs';
import { clock, today, uid } from './format';

export const pick = r => ({ status: r?.status || '', auto: r?.auto || '', in: r?.in || '', out: r?.out || '', work: r?.work || [], spells: r?.spells || [], none: !!r?.none });
// Who marked the person in, and what was filled in only on a later day. Shown to owners in the managers' record.
const META = ['inBy', 'inName', 'inDay', 'outLate', 'outName', 'workLate', 'workName'], meta = r => Object.fromEntries(META.map(k => [k, r?.[k] || '']));
function nextMeta(m, before, next, date, who) {
  const x = { ...m }, late = date < today() && (x.inDay || date) === date;
  if (next.in && !before.in) Object.assign(x, { inBy: who.by, inName: who.byName, inDay: today() });
  if (!next.in) Object.assign(x, { inBy: '', inName: '', inDay: '' });
  if (!next.out) Object.assign(x, { outLate: '', outName: '' }); else if (!before.out && before.in && late) Object.assign(x, { outLate: who.at, outName: who.byName });
  const had = before.work.length || before.none, has = next.work.length || next.none;
  if (!has) Object.assign(x, { workLate: '', workName: '' }); else if (!had && before.out && late && next.status === 'C') Object.assign(x, { workLate: who.at, workName: who.byName });
  return x;
}

// One person's attendance for one day, with a way to change it and undo.
export function useRecord(s, date, saved) {
  const { user, can, cfg, batch, toast, isLocked, offLock, ask, store, fixFor } = useApp();
  const r = { date, staffId: s.id, ...pick(saved), ...meta(saved), ...Object.fromEntries(Object.keys(PARTS).map(k => [k, saved?.[k] || 0])) }, plan = at(s.hoursHist, date) || { start: '09:00', end: '18:00' };
  // Two quick changes in a row must build on each other, even before the first comes back from the database.
  const latest = useRef(r);
  useEffect(() => { latest.current = r; });
  const rule = rulesOn(cfg, date), short = isShort(s, r, rule);
  // `boss` may change locked entries without asking.
  const boss = can('fixes'), viewOnly = !boss && !can('att_edit'), locked = viewOnly || isLocked(s.id, date), old = !boss && date < addDays(today(), -cfg.editDays), off = offLock(s, date);

  const change = (c, message) => {
    if (viewOnly) { toast('You can only view attendance.'); return false; }
    if (locked) { toast('This month is paid and closed. An owner can open it again in Salary.'); return false; }
    if (off) { toast(`${s.name}: this is the weekly off. An owner must allow work first.`); return false; }
    const before = pick(latest.current), next = pick({ ...before, ...c }), id = `${date}_${s.id}`, who = { by: user.uid, byName: user.name || '', at: new Date().toISOString() };
    if (isWorking(next.status) && !next.in) { toast(`${s.name}: enter the In time first.`); return false; }
    const wrong = isMixed(next) && spellProblem(next);
    if (wrong) { toast(`${s.name}: ${wrong}${c.work ? '' : ' (Roasting tab)'}.`); return false; }
    // Managers can always fill in what is missing. Changing something saved earlier needs an owner.
    // Clearing a whole entry needs its own tick, except to undo a wrong tap within a minute.
    const clears = before.status && !next.status && !can('att_del') && Date.now() > ms(latest.current.lockIn) + 55000;
    if (!boss && (clears || (old && (!before.status || altered(before, next))) || needsOwner({ ...latest.current, ...before }, next, { now: Date.now(), lockMins: cfg.lockMins, fullDay: can('fullDay') }))) {
      if (JSON.stringify(before) === JSON.stringify(next)) return true;
      if (fixFor(id)) toast(`${s.name}: a change request is already waiting for an owner.`);
      else ask({ kind: 'fix', s, date, before, next, plan, redo: n => isWorking(n.status) ? pick({ ...n, ...judge(s, n, rule, plan) }) : n });
      return 'ask';
    }
    const m = nextMeta(meta(latest.current), before, next, date, who);
    // Each part is stamped once, when it is first saved. Clearing and entering again does not restart the minutes.
    const stamps = Object.keys(PARTS).filter(k => !latest.current[k] && !PARTS[k](before) && PARTS[k](next));
    latest.current = { ...latest.current, ...next, ...m, ...Object.fromEntries(stamps.map(k => [k, Date.now()])) };
    const rec = { date, staffId: s.id, ...next, ...m, ...who, ...Object.fromEntries(stamps.map(k => [k, store.stamp()])) }, ops = [];
    if (altered(before, next)) { rec.rev = uid(); ops.push(['history', rec.rev, { attendanceId: id, staffId: s.id, date, before, after: next, ...who }]); }
    batch([['attendance', id, rec, 'merge'], ...ops]);
    if (message) toast(message, () => change(before));
    return true;
  };
  // Saves times and works out the kind of day: too late means a half day by itself.
  const setTimes = (t, message = '', sure = false) => {
    const next = { ...latest.current, ...t };
    const odd = !sure && !locked && !off && oddTime(plan, next, Object.keys(t).filter(k => t[k] && t[k] !== latest.current[k]));
    if (odd) {
      const k = odd.k === 'in' ? 'In' : 'Out', again = v => setTimes({ ...t, [odd.k]: v }, message, true);
      ask({ title: 'Check AM and PM', text: `${s.name}: ${k} is ${clock(odd.time)}${odd.k === 'out' ? `, but In is ${clock(next.in)}` : ''}. Is that right?`, options: [odd.fix && [`No, it is ${clock(odd.fix)}`, () => again(odd.fix), 'main'], [`Yes, ${clock(odd.time)} is right`, () => again(odd.time)], ['Cancel', null, 'cancel']].filter(Boolean) });
      return 'ask';
    }
    if (!next.in && next.out) { toast(`${s.name}: ${latest.current.in ? 'type the right In time, or tap ⋯ and Clear' : 'enter the In time first'}.`); return false; }
    if (!next.in && !next.out) return change({ ...t, ...(t.in === '' || t.out === '' ? { status: '', auto: '' } : {}) });
    const j = judge(s, next, rule, plan), why = j.auto !== latest.current.auto && { late: 'late, half day', early: 'left early, half day' }[j.auto];
    const was = isShort(s, latest.current, rule), short = !was && isShort(s, { ...next, ...j }, rule) && `under ${rule.minMins / 60} hours, no pay`, news = [why, short].filter(Boolean).join(', ');
    return change({ ...t, ...j }, message || news ? `${message || s.name}${news ? `, ${news}` : ''}` : '');
  };
  const setStatus = (k, message) => {
    const now = latest.current, auto = ['late', 'early'].includes(now.auto);
    if (k === 'P' && auto && !can('fullDay')) { toast(`${now.auto === 'late' ? 'Came late' : 'Left early'}. Only an owner can make this a full day.`); return false; }
    return change({ status: k, auto: k !== 'P' ? '' : can('fullDay') && isShort(s, now, rule) ? 'paid' : auto ? 'ok' : ['ok', 'paid'].includes(now.auto) ? now.auto : '' }, message);
  };
  return { r, latest, plan, viewOnly, old, off, rule, short, locked, change, setTimes, setStatus };
}
