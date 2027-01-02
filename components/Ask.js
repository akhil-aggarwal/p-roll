'use client';
import { useState } from 'react';
import { isMixed, isWorking, spellProblem } from '@/lib/pay.mjs';
import { oddTime } from '@/lib/locks.mjs';
import { clock, nice, num, STATUS, uid } from '@/lib/format';
import { useApp } from './App';
import { Modal } from './ui';

// An entry in words, for requests and the change record.
export const said = (x, item = () => 'Item') => !x?.status ? 'Not marked' : [STATUS[x.status], x.in && `in ${clock(x.in)}`, x.out && `out ${clock(x.out)}`,
  x.work?.length > 0 && x.work.map(w => `${item(w.item)} ${num(+w.kg)} kg`).join(', '), x.spells?.length > 0 && x.status !== 'C' && `roasting ${x.spells.map(y => `${clock(y.from)} to ${clock(y.to)}`).join(' and ')}`].filter(Boolean).join(', ');

// One window for the whole app: a quick question, or a request to the owners.
export default function Ask({ a, onClose }) { return a.kind === 'fix' ? <Fix a={a} onClose={onClose} /> : <Sure a={a} onClose={onClose} />; }

function Sure({ a, onClose }) {
  return <Modal onClose={onClose}><div className="stackup"><div><h2>{a.title}</h2><p>{a.text}</p></div>
    {a.options.map(([label, run, kind]) => <button key={label} className={kind || ''} onClick={() => { onClose(); run?.(); }}>{label}</button>)}</div></Modal>;
}

function Fix({ a: { s, date, before, next, redo, plan }, onClose }) {
  const { find, batch, toast, user, cfg, fixFor, store } = useApp(), [want, setWant] = useState(next), item = id => find('items', id)?.name || 'Item', id = `${date}_${s.id}`;
  const time = (k, v) => setWant(w => redo({ ...w, [k]: v })), same = JSON.stringify(want) === JSON.stringify(before), odd = isWorking(want.status) && oddTime(plan, want);
  function send(e) {
    e.preventDefault(); const reason = e.currentTarget.elements.reason.value.trim();
    const wrong = same ? 'nothing is different yet' : isWorking(want.status) && !want.in ? 'enter the In time' : isMixed(want) ? spellProblem(want) : '';
    if (wrong) return toast(`${s.name}: ${wrong}.`);
    if (fixFor(id)) return toast('A request for this entry is already waiting.');
    const key = uid();
    batch([['fixes', key, { attendanceId: id, staffId: s.id, date, before, after: want, reason, state: 'waiting', by: user.uid, byName: user.name || '', at: new Date().toISOString() }]]).then(() => store.notify('fixes', key));
    toast('Sent to the owners. The entry changes only after one of them approves.'); onClose();
  }
  return <Modal onClose={onClose}><form onSubmit={send}><div><h2>Ask an owner to change this</h2><p className="soft">{s.name}, {nice(date)}. Saved entries lock after {cfg.lockMins} minutes.</p></div>
    <p><small>Now</small><br /><b>{said(before, item)}</b></p>
    {isWorking(want.status) && <div className="times">{[['in', 'In time'], ['out', 'Out time']].map(([k, t]) => <label key={k}>{t}<input type="time" value={want[k]} onChange={e => time(k, e.target.value)} /></label>)}</div>}
    <p><small>Change to</small><br /><b>{said(want, item)}</b></p>
    {odd && <p className="warn">Check AM and PM: {odd.k === 'in' ? 'In' : 'Out'} is {clock(odd.time)}.</p>}
    <label>Reason<input name="reason" required maxLength={200} autoComplete="off" /></label>
    <div className="row"><button className="main grow">Send to owners</button><button type="button" className="cancel" onClick={onClose}>Cancel</button></div></form></Modal>;
}
