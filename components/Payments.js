'use client';
import { useState } from 'react';
import { addDays } from '@/lib/pay.mjs';
import { byName, nice, rs, today, when } from '@/lib/format';
import { isTrial } from '@/lib/store';
import { useApp, useRows } from './App';
import { useShell } from './Shell';
import { Modal, Pic } from './ui';
import GiveMoney from './GiveMoney';

const STATE = { waiting: 'Waiting for an owner', approved: 'Approved', rejected: 'Not approved' };
export default function Payments() {
  const { data, find, owner } = useApp(), { go, requests } = useShell(), t = today();
  const [give, setGive] = useState(false), [who, setWho] = useState(''), [edit, setEdit] = useState(null);
  const rows = useRows('payments', [addDays(t, -45), t]), recent = useRows('requests', [addDays(t, -7), t]) || [];
  const list = (rows || []).filter(p => !who || p.staffId === who).sort((a, b) => a.date + a.at < b.date + b.at ? 1 : -1), days = [...new Set(list.map(p => p.date))];
  const name = id => find('staff', id)?.name || 'Removed person';
  return <>
    <button className="main bigbtn" onClick={() => setGive(true)}>Give money</button>
    {owner && requests.length > 0 && <button className="note" onClick={() => go('alerts')}>{requests.length} {requests.length === 1 ? 'request is' : 'requests are'} waiting for your approval</button>}
    {!owner && recent.sort((a, b) => a.at < b.at ? 1 : -1).map(q => <div key={q.id} className={`card req ${q.state}`}><div className="row between"><b>{name(q.staffId)}, {rs(q.amount)}</b><span className="tag">{STATE[q.state]}</span></div><small>{q.state === 'approved' ? 'You can give the money now.' : q.state === 'waiting' ? 'Do not give the money yet.' : 'Do not give this money.'} Asked {when(q.at)}.</small></div>)}
    <label>Show<select id="who" value={who} onChange={e => setWho(e.target.value)}><option value="">Everyone</option>{[...data.staff].sort(byName).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    {isTrial && !owner && <small>Sample staff and payments, saved in this browser only.</small>}
    {!rows ? <p>Loading…</p> : days.map(d => { const its = list.filter(p => p.date === d); return <section className="paylist" key={d}><div className="row between"><h3>{d === t ? 'Today' : nice(d)}</h3><b className="money">{rs(its.reduce((n, p) => n + p.amount, 0))}</b></div>
      {its.map(p => { const inner = <><span className="grow"><b>{name(p.staffId)}</b><small>{[p.kind === 'final' ? 'Final payment' : p.note, p.reason && `Reason: ${p.reason}`, `by ${p.byName || 'someone'}`].filter(Boolean).join(', ')}</small></span><span className="money">{rs(p.amount)}</span></>, s = find('staff', p.staffId);
        return owner ? <button key={p.id} className="payrow" onClick={() => setEdit(p)}>{s && <Pic s={s} />}{inner}</button> : <div key={p.id} className="payrow">{s && <Pic s={s} />}{inner}</div>; })}</section>; })}
    {rows && !days.length && <p className="soft">No payments in the last 45 days.</p>}
    {give && <GiveMoney onClose={() => setGive(false)} />}
    {edit && <EditPayment p={edit} name={name(edit.staffId)} onClose={() => setEdit(null)} />}
  </>;
}

// Owners only.
export function EditPayment({ p, name, onClose }) {
  const { batch, toast } = useApp(), [sure, setSure] = useState(false);
  if (p.settled) return <Modal onClose={onClose}><div className="stackup"><h2>{name}</h2><p>{rs(p.amount)} on {nice(p.date)}{p.note && `, ${p.note}`}, by {p.byName}.</p><p className="soft">This payment belongs to a month that is paid and closed. To change it, open that month again in Salary.</p><button className="main" onClick={onClose}>Close</button></div></Modal>;
  function submit(e) {
    e.preventDefault(); const f = e.currentTarget.elements;
    batch([['payments', p.id, { amount: +f.amount.value, date: f.date.value, note: f.note.value.trim() }, 'merge']]); toast('Payment changed'); onClose();
  }
  return (
    <Modal onClose={onClose}><form onSubmit={submit}><div><h2>{name}</h2><p className="soft">Entered by {p.byName} on {when(p.at)}{p.reason && `. Reason: ${p.reason}`}</p></div>
      <div className="two"><label>Amount (₹)<input type="number" name="amount" inputMode="numeric" min="1" step="1" required defaultValue={p.amount} /></label><label>Date<input type="date" name="date" required max={today()} defaultValue={p.date} /></label></div>
      <label>Remark<input name="note" maxLength={120} defaultValue={p.note} /></label>
      <div className="row"><button className="main grow">Save</button><button type="button" className="cancel" onClick={onClose}>Cancel</button>
        <button type="button" className="remove" onClick={() => { if (!sure) return setSure(true); batch([['payments', p.id, null, 'delete']]); toast('Payment deleted'); onClose(); }}>{sure ? 'Tap again to delete' : 'Delete'}</button></div>
    </form></Modal>
  );
}
