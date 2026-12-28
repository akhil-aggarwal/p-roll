'use client';
import { useEffect, useRef } from 'react';
import { useApp } from '@/components/App';
import { addDays, at, isMixed, isWorking, spellProblem } from './pay.mjs';
import { altered, isShort, judge, rulesOn } from './rules.mjs';
import { today, uid } from './format';

const pick = r => ({ status: r?.status || '', auto: r?.auto || '', in: r?.in || '', out: r?.out || '', work: r?.work || [], spells: r?.spells || [], none: !!r?.none });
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
  const { user, owner, can, cfg, batch, toast, isLocked, offLock } = useApp();
  const r = { date, staffId: s.id, ...pick(saved), ...meta(saved) }, plan = at(s.hoursHist, date) || { start: '09:00', end: '18:00' };
  // Two quick changes in a row must build on each other, even before the first comes back from the database.
  const latest = useRef(r);
  useEffect(() => { latest.current = r; });
  const rule = rulesOn(cfg, date), short = isShort(s, r, rule);
  const locked = isLocked(s.id, date), old = !owner && date < addDays(today(), -cfg.editDays), off = offLock(s, date);

  const change = (c, message) => {
    if (locked) { toast('This month is paid and closed. An owner can open it again in Salary.'); return false; }
    if (off) { toast(`${s.name}: this is the weekly off. An owner must allow work first.`); return false; }
    const before = pick(latest.current), next = pick({ ...before, ...c }), id = `${date}_${s.id}`, who = { by: user.uid, byName: user.name || '', at: new Date().toISOString() };
    if (isWorking(next.status) && !next.in) { toast(`${s.name}: enter the In time first.`); return false; }
    const wrong = isMixed(next) && spellProblem(next);
    if (wrong) { toast(`${s.name}: ${wrong}${c.work ? '' : ' (Roasting tab)'}.`); return false; }
    // An older day can still be finished, but not changed.
    if (old && (!before.status || altered(before, next))) { toast(`Only an owner can change days older than ${cfg.editDays} ${cfg.editDays === 1 ? 'day' : 'days'}.`); return false; }
    const m = nextMeta(meta(latest.current), before, next, date, who);
    latest.current = { ...latest.current, ...next, ...m };
    const rec = { date, staffId: s.id, ...next, ...m, ...who }, ops = [];
    if (altered(before, next)) { rec.rev = uid(); ops.push(['history', rec.rev, { attendanceId: id, staffId: s.id, date, before, after: next, ...who }]); }
    batch([['attendance', id, rec], ...ops]);
    if (message) toast(message, () => change(before));
    return true;
  };
  // Saves times and works out the kind of day: too late means a half day by itself.
  const setTimes = (t, message = '') => {
    const next = { ...latest.current, ...t };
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
  return { r, latest, plan, old, off, rule, short, locked, change, setTimes, setStatus };
}
