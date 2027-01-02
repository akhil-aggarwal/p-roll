'use client';
import { addDays, at } from '@/lib/pay.mjs';
import { altered, applyFix, rulesOn } from '@/lib/rules.mjs';
import { pick } from '@/lib/useRecord';
import { nice, today, uid, when } from '@/lib/format';
import { useApp, useRows } from './App';
import { said } from './Ask';

// Owners: requests to change a locked entry.
export function FixRequests() {
  const { data, find, store, batch, toast, user, cfg, isLocked } = useApp(), rows = [...(data.fixes || [])].sort((a, b) => a.at < b.at ? -1 : 1), item = id => find('items', id)?.name || 'Item', name = id => find('staff', id)?.name || 'Removed person';
  async function decide(q, state) {
    const who = { by: user.uid, byName: user.name || '', at: new Date().toISOString() }, done = ['fixes', q.id, { state, decided: who }, 'merge'];
    if (state === 'rejected') { batch([done]); return toast('Request rejected. The entry stays as it was.'); }
    if (isLocked(q.staffId, q.date)) return toast('This month is paid and closed. Open it again in Salary first.');
    let now; try { now = pick(await store.get('attendance', q.attendanceId)); } catch (e) { return toast(e.message); }
    const s = find('staff', q.staffId), fixed = s && applyFix(s, now, pick(q.before), pick(q.after), rulesOn(cfg, q.date), at(s.hoursHist, q.date) || { start: '09:00', end: '18:00' });
    if (!fixed) return toast('Someone has changed this part since the request. Reject it and check the day in Attendance.');
    const after = pick(fixed), rec = { date: q.date, staffId: q.staffId, ...after, ...who }, ops = [done];
    if (!now.in && after.in) Object.assign(rec, { inBy: q.by, inName: q.byName, inDay: today() });
    if (altered(now, after)) { rec.rev = uid(); ops.push(['history', rec.rev, { attendanceId: q.attendanceId, staffId: q.staffId, date: q.date, before: now, after, ...who, askedBy: q.byName, reason: q.reason }]); }
    batch([['attendance', q.attendanceId, rec, 'merge'], ...ops]); toast(`Approved. ${name(q.staffId)}'s entry is changed.`);
  }
  return rows.length > 0 && <><h2>Change requests</h2>{rows.map(q => <section key={q.id} className="card ask" data-fix={q.staffId}><div className="row between"><h3>{name(q.staffId)}</h3><b>{nice(q.date)}</b></div>
    <p><small>Before</small><br />{said(q.before, item)}</p><p><small>Change to</small><br /><b>{said(q.after, item)}</b></p><p>Reason: {q.reason}</p><small>Asked by {q.byName}, {when(q.at)}</small>
    <div className="row"><button className="excel grow" onClick={() => decide(q, 'approved')}>Approve</button><button className="remove grow" onClick={() => decide(q, 'rejected')}>Reject</button></div></section>)}</>;
}

// Managers: what happened to their own requests this week.
export function MyFixes() {
  const { user, find } = useApp(), t = today(), rows = useRows('fixes', [addDays(t, -7), t])?.filter(q => q.by === user.uid).sort((a, b) => a.at < b.at ? 1 : -1) || [], item = id => find('items', id)?.name || 'Item';
  return rows.length > 0 && <><h2>Your change requests</h2><div className="list">{rows.map(q => <div key={q.id} className="card"><span className="row between"><b>{find('staff', q.staffId)?.name || 'Removed person'}, {nice(q.date)}</b><span className={`tag ${q.state === 'waiting' ? 'hot' : q.state === 'approved' ? 'm-P' : 'm-A'}`}>{{ waiting: 'Waiting', approved: 'Approved', rejected: 'Rejected' }[q.state]}</span></span><small>{said(q.after, item)}</small></div>)}</div></>;
}
