'use client';
import { useEffect, useRef } from 'react';
import { useApp } from '@/components/App';
import { at } from './pay.mjs';
import { altered, isShort, judge, rulesOn } from './rules.mjs';
import { uid } from './format';

const pick = r => ({ status: r?.status || '', auto: r?.auto || '', in: r?.in || '', out: r?.out || '', work: r?.work || [] });

// One person's attendance for one day, with a way to change it and undo.
export function useRecord(s, date, saved) {
  const { user, owner, cfg, batch, toast, isLocked } = useApp();
  const r = { date, staffId: s.id, ...pick(saved) }, plan = at(s.hoursHist, date) || { start: '09:00', end: '18:00' };
  // Two quick changes in a row must build on each other, even before the first comes back from the database.
  const latest = useRef(r);
  useEffect(() => { latest.current = r; });
  const rule = rulesOn(cfg, date), short = isShort(s, r, rule);
  const locked = isLocked(s.id, date);

  const change = (c, message) => {
    if (locked) { toast('This month is paid and closed. An owner can open it again in Salary.'); return false; }
    const before = pick(latest.current), next = pick({ ...before, ...c }), id = `${date}_${s.id}`, who = { by: user.uid, byName: user.name || '', at: new Date().toISOString() };
    latest.current = { ...latest.current, ...next };
    const rec = { date, staffId: s.id, ...next, ...who }, ops = [];
    if (altered(before, next)) { rec.rev = uid(); ops.push(['history', rec.rev, { attendanceId: id, staffId: s.id, date, before, after: next, ...who }]); }
    batch([['attendance', id, rec], ...ops]);
    if (message) toast(message, () => change(before));
    return true;
  };
  // Saves times and works out the kind of day: too late means a half day by itself.
  const setTimes = (t, message = '') => {
    const next = { ...latest.current, ...t };
    if (!next.in && !next.out) return change({ ...t, ...(t.in === '' || t.out === '' ? { status: '', auto: '' } : {}) });
    const j = judge(s, next, rule, plan), why = j.auto !== latest.current.auto && { late: 'late, half day', early: 'left early, half day' }[j.auto];
    const was = isShort(s, latest.current, rule), short = !was && isShort(s, { ...next, ...j }, rule) && `under ${rule.minMins / 60} hours, no pay`, news = [why, short].filter(Boolean).join(', ');
    return change({ ...t, ...j }, message || news ? `${message || s.name}${news ? `, ${news}` : ''}` : '');
  };
  const setStatus = (k, message) => {
    const now = latest.current, auto = ['late', 'early'].includes(now.auto);
    if (k === 'P' && auto && !owner) { toast(`${now.auto === 'late' ? 'Came late' : 'Left early'}. Only an owner can make this a full day.`); return false; }
    return change({ status: k, auto: k !== 'P' ? '' : owner && isShort(s, now, rule) ? 'paid' : auto ? 'ok' : ['ok', 'paid'].includes(now.auto) ? now.auto : '' }, message);
  };
  return { r, latest, plan, rule, short, locked, change, setTimes, setStatus };
}
