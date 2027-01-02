'use client';
import { nice, rs, when } from '@/lib/format';
import { useApp } from './App';

// Payments that someone other than an owner changed or deleted.
export default function PayChanges({ rows, name }) {
  const { batch, toast, user } = useApp(), said = p => `${rs(p.amount)} on ${nice(p.date)}${p.note ? `, ${p.note}` : ''}`;
  return rows.length > 0 && <><h2>Changed payments</h2>{[...rows].sort((a, b) => a.at < b.at ? 1 : -1).map(w => <section key={w.id} className="card over"><div className="row between"><h3>{name(w.staffId)}</h3><b>{w.after ? 'Changed' : 'Deleted'}</b></div>
    <p><small>Before</small><br />{said(w.before)}</p>{w.after && <p><small>After</small><br /><b>{said(w.after)}</b></p>}<p>Reason: {w.reason}</p><small>By {w.byName}, {when(w.at)}</small>
    <button onClick={() => { batch([['paylog', w.id, { checked: true, checkedBy: user.name || '', checkedAt: new Date().toISOString() }, 'merge']]); toast('Marked as checked'); }}>Mark as checked</button></section>)}</>;
}
