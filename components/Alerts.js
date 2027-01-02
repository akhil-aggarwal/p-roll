'use client';
import { useState } from 'react';
import { give } from '@/lib/ledger.mjs';
import { rulesOn } from '@/lib/rules.mjs';
import { nice, rs, today, when } from '@/lib/format';
import { useApp, useRows } from './App';
import { useShell } from './Shell';
import { MoneyBar } from './ui';
import NotifyCard from './NotifyCard';
import PayChanges from './PayChanges';
import { FixRequests, MyFixes } from './Fixes';

const TEXT = { unmarked: ['not marked', 'Attendance was not marked'], noOut: ['no out time', 'Out time is missing'], noWork: ['roasting missing', 'In and out time given, but no roasting work'] };
export default function Alerts() {
  const { can, user, cfg, find, batch, toast } = useApp(), { go, todo, warnings, requests, money, count, noPay, offAsks, paylog } = useShell(), [old, setOld] = useState(false), t = today(), keepPct = rulesOn(cfg, t).keepPct;
  const name = id => find('staff', id)?.name || 'Removed person', stamp = () => ({ by: user.uid, byName: user.name || user.email, at: new Date().toISOString() });
  function approve(q) {
    const a = give({ body: { staffId: q.staffId, amount: q.amount, date: t, key: q.id, note: [q.note, `Asked by ${q.byName}`].filter(Boolean).join(', '), reason: q.reason, sure: true }, staff: find('staff', q.staffId), pos: money[q.staffId], cfg, user: { ...user, role: 'owner' }, now: new Date().toISOString(), today: t });
    if (a.status !== 'saved') return toast(a.message || 'Not saved');
    batch([...a.writes, ['requests', q.id, { state: 'approved', decided: stamp() }, 'merge']]); toast(`Approved. ${rs(q.amount)} added to ${name(q.staffId)}'s payments.`);
  }
  return <>
    {!count && <p className="left all">Nothing to check</p>}
    {can('fixes') && <FixRequests />}
    {offAsks.length > 0 && <><h2>Work on an off day</h2>{offAsks.map(q => { const say = state => { batch([['offwork', q.id, { state, decided: stamp() }, 'merge']]); toast(state === 'approved' ? `${name(q.staffId)} may work. Attendance is open now.` : `${name(q.staffId)} may not work that day`); };
      return <section key={q.id} className="card ask"><div className="row between"><h3>{name(q.staffId)}</h3><b>{q.date === t ? 'Today' : nice(q.date)}</b></div><p>{q.reason}</p><small>Asked by {q.byName}, {when(q.at)}. If you allow it, this day is paid extra.</small>
        <div className="row"><button className="excel grow" onClick={() => say('approved')}>Allow work</button><button className="remove grow" onClick={() => say('rejected')}>Do not allow</button></div></section>; })}</>}
    {can('over') && requests.length > 0 && <><h2>Approve</h2>{requests.map(q => { const m = money?.[q.staffId]; return <section key={q.id} className="card ask"><div className="row between"><h3>{name(q.staffId)}</h3><b className="money">{rs(q.amount)}</b></div>
      <p>{q.reason}</p><small>Asked by {q.byName}, {when(q.at)}. This is more than earned so far{m && m.paid + q.amount > m.earned ? `, by ${rs(m.paid + q.amount - m.earned)}` : ''}.</small>{m && <MoneyBar earned={m.earned} paid={m.paid} keepPct={keepPct} />}
      <div className="row"><button className="excel grow" onClick={() => approve(q)}>Approve</button><button className="remove grow" onClick={() => { batch([['requests', q.id, { state: 'rejected', decided: stamp() }, 'merge']]); toast('Request rejected'); }}>Reject</button></div></section>; })}</>}
    {can('over') && warnings.length > 0 && <><h2>Payments over the limit</h2>{[...warnings].sort((a, b) => a.at < b.at ? 1 : -1).map(w => <Warning key={w.id} w={w} name={name} onCheck={() => { batch([['warnings', w.id, { checked: true, checkedBy: user.name || user.email, checkedAt: new Date().toISOString() }, 'merge']]); toast('Marked as checked'); }} />)}</>}
    {can('over') && <PayChanges rows={paylog} name={name} />}
    {noPay.length > 0 && <button className="card remind" onClick={() => go(can('staff_view') ? 'staff' : 'salary')}><span className="row between"><b>Salary not set</b><span className="tag hot">{noPay.length} {noPay.length === 1 ? 'person' : 'people'}</span></span><span>They earn nothing until it is set: {noPay.slice(0, 6).map(s => s.name).join(', ')}{noPay.length > 6 && ` and ${noPay.length - 6} more`}</span></button>}
    {todo.length > 0 && <><h2>Attendance</h2><div className="list">{todo.map(a => <button key={a.kind + a.date} className="card remind" onClick={() => go(a.kind === 'noWork' ? 'roast' : 'day', { date: a.date, only: a.kind === 'noWork' ? '' : a.kind })}><span className="row between"><b>{a.date === t ? 'Today' : nice(a.date)}</b><span className="tag hot">{a.people.length} {TEXT[a.kind][0]}</span></span><span>{TEXT[a.kind][1]}: {a.people.slice(0, 6).map(s => s.name).join(', ')}{a.people.length > 6 && ` and ${a.people.length - 6} more`}</span></button>)}</div></>}
    {!can('fixes') && can('att_edit') && <MyFixes />}
    {['fixes', 'offwork', 'over'].some(can) && <NotifyCard />}
    {can('over') && <button onClick={() => setOld(!old)}>{old ? 'Hide' : 'Show'} checked warnings</button>}
    {old && <Checked name={name} />}
  </>;
}
function Checked({ name }) {
  const rows = useRows('warnings', { checked: true });
  return !rows ? <p>Loading…</p> : rows.length ? [...rows].sort((a, b) => a.at < b.at ? 1 : -1).slice(0, 60).map(w => <Warning key={w.id} w={w} name={name} />) : <p className="soft">None yet.</p>;
}
const Warning = ({ w, name, onCheck }) => (
  <section className={`card ${onCheck ? 'over' : ''}`}><div className="row between"><h3>{name(w.staffId)}</h3><b className="money">{rs(w.amount)}</b></div>
    <p>Reason: {w.reason}</p><small>Given by {w.byName}, {when(w.at)}. Earned {rs(w.earned)}, already taken {rs(w.paidBefore)}. Over your limit by {rs(w.overBy)}.</small>
    {onCheck ? <button onClick={onCheck}>Mark as checked</button> : <small>Checked by {w.checkedBy}, {when(w.checkedAt)}</small>}</section>
);
