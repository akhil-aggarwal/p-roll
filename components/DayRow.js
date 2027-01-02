'use client';
import { useState } from 'react';
import { hours, isMixed, isWorking } from '@/lib/pay.mjs';
import { clock, nice, num, STATUS, today } from '@/lib/format';
import { nowTime, readTime } from '@/lib/time.mjs';
import { useRecord } from '@/lib/useRecord';
import { useApp } from './App';
import { Icon } from './icons';
import { Modal, Pic } from './ui';
import MoreSheet from './MoreSheet';

const brief = t => clock(t).replace(/ [AP]M/, '');

export default function DayRow({ s, date, saved, typing, onDayChanged }) {
  const { toast, can, batch, user, store, ask: sure, fixFor } = useApp(), rec = useRecord(s, date, saved), { r, latest, plan, rule, short, locked, viewOnly, off, setTimes, setStatus } = rec;
  const [more, setMore] = useState(false), [ask, setAsk] = useState(false);
  const away = r.status === 'A' || r.status === 'O', worked = isWorking(r.status) ? hours(r.in, r.out) : 0;

  // On a weekly off: an owner allows the work at once, a manager asks for it with a reason.
  const mine = () => ({ date, staffId: s.id, by: user.uid, byName: user.name || user.email || '', at: new Date().toISOString() });
  function allow() { batch([['offwork', `${date}_${s.id}`, { ...(off === 'off' ? { ...mine(), reason: '' } : {}), state: 'approved', decided: { by: user.uid, byName: user.name || '', at: new Date().toISOString() } }, 'merge']]); toast(`${s.name} may work on this off day`); }
  function send(e) { e.preventDefault(); batch([['offwork', `${date}_${s.id}`, { ...mine(), state: 'waiting', reason: e.currentTarget.reason.value.trim() }]]).then(() => store.notify('offwork', `${date}_${s.id}`)); setAsk(false); toast('Sent to the owners. Attendance opens after one of them allows it.'); }

  const stamp = k => {
    if (date !== today()) return onDayChanged();
    const t = nowTime();
    const save = () => setTimes({ [k]: t }, `${s.name}: ${k === 'in' ? 'in' : 'out'} ${clock(t)}`, true), came = latest.current.in;
    // In and Out share one place on the screen, so a second tap by mistake is easy.
    if (k === 'out' && hours(came, t) < .5) return sure({ title: 'Mark Out now?', text: `${s.name} came at ${clock(came)}, just now. Is the person leaving?`, options: [['No, still working', null, 'main'], [`Yes, out ${clock(t)}`, save]] });
    save();
  };
  const absent = () => setStatus(latest.current.status === 'A' ? '' : 'A', `${s.name}: ${latest.current.status === 'A' ? 'absent removed' : 'absent'}`);

  // Returns what the box did, or false when the text makes no sense.
  function typed(k, text) {
    const t = text.trim();
    if (!t) return setTimes({ [k]: '' });
    const mark = k === 'in' && { a: 'A', o: 'O' }[t.toLowerCase()];
    if (/^[phc]$/i.test(t)) { toast(`${s.name}: type the In time, not ${t.toUpperCase()}. For half day or contract, tap ⋯ after the time.`); return false; }
    if (mark) return setStatus(mark) && mark;
    const v = readTime(t, k === 'in' ? plan.start : plan.end);
    if (!v) { toast(`${s.name}: "${t}" is not a time. Type it like 905 or 9:05.`); return false; }
    return setTimes({ [k]: v });
  }

  const note = short ? `Under ${rule.minMins / 60} hours, no pay` : { late: 'Late, half day', early: 'Left early, half day' }[r.auto] || (isMixed(r) ? 'Factory + roasting' : r.status === 'H' ? 'Half day' : r.status === 'C' ? 'Contract' : r.status === 'P' && !r.in && !r.out ? 'Present' : '');
  const waiting = fixFor(`${date}_${s.id}`);
  const who = <div className="who"><b>{s.name}</b>{!typing && r.in && !away && <small className="times-line">{brief(r.in)}{r.out ? ` to ${brief(r.out)}` : ''}</small>}{note && <small className={short ? 'warn' : `m-${r.status}`}>{note}</small>}{waiting && <small className="warn">Change asked</small>}{worked >= 13 && <small className="warn">{num(worked)} hours, please check</small>}</div>;
  const dots = <button className="dots" aria-label={`More for ${s.name}`} tabIndex={typing ? -1 : 0} onClick={() => setMore(true)}>⋯</button>;
  const abs = <button className={`m-A abs ${r.status === 'A' ? 'on' : ''}`} aria-label={`${s.name} absent`} aria-pressed={r.status === 'A'} tabIndex={typing ? -1 : 0} disabled={locked} onClick={absent}>A</button>;
  const next = !r.in && !r.out ? 'in' : !r.out ? 'out' : '';
  return (
    <div className={`drow ${typing ? '' : 'tapping'}`} data-id={s.id}>
      {!typing && <Pic s={s} />}
      {who}
      {off && (!locked || can('offwork')) ? <span className="closed offday"><span className="m-O tag">{off === 'waiting' ? 'Waiting for owner' : off === 'rejected' ? 'Not allowed' : 'Weekly off'}</span>{can('offwork') ? <button onClick={allow}>Allow work</button> : off === 'off' && <button onClick={() => setAsk(true)}>Ask owner</button>}</span> : locked ? <span className="closed">{!viewOnly && <Icon name="lock" />}{away ? STATUS[r.status] : r.in || r.out ? `${brief(r.in) || '?'} to ${brief(r.out) || '?'}` : STATUS[r.status] || (off ? 'Weekly off' : viewOnly ? 'Not marked' : 'Closed')}</span> : typing ? <>
        <TimeBox label={`${s.name} in time`} value={away || (r.status && !r.in) ? { A: 'A', O: 'Off', P: 'P', H: 'H', C: 'C' }[r.status] : clock(r.in)} className={away ? `m-${r.status} on` : ''} row={s.id} onCommit={t => typed('in', t)} />
        <TimeBox label={`${s.name} out time`} value={away ? '' : clock(r.out)} disabled={away} row={s.id} onCommit={t => typed('out', t)} />
        {abs}{dots}
      </> : <>
        {away ? <button className={`one on m-${r.status}`} onClick={() => setMore(true)}>{STATUS[r.status]}</button>
          : next ? <button className={`one ${next}`} aria-label={`${s.name} ${next} now`} onClick={() => stamp(next)}>{next === 'in' ? 'In' : 'Out'}</button>
            : <button className="one done" aria-label={`${s.name} done, change`} onClick={() => setMore(true)}>Done</button>}
        {next === 'in' || r.status === 'A' ? abs : <span />}{dots}
      </>}
      {ask && <Modal onClose={() => setAsk(false)}><form onSubmit={send}><div><h2>Work on off day</h2><p className="soft">{s.name}, {nice(date)}</p></div>
        <label>Why is {s.name} needed today?<input name="reason" required maxLength={200} autoComplete="off" /></label><p>Do not let the person start work until an owner allows it.</p>
        <div className="row"><button className="main grow">Send to owners</button><button type="button" className="cancel" onClick={() => setAsk(false)}>Cancel</button></div></form></Modal>}
      {more && <MoreSheet s={s} date={date} rec={rec} onClose={() => setMore(false)} />}
    </div>
  );
}

// A box for typing times quickly: Enter or Tab saves and moves to the next box.
function TimeBox({ label, value, onCommit, row, disabled, className = '' }) {
  const [draft, setDraft] = useState(null), [bad, setBad] = useState(false);
  function commit() {
    if (draft === null) return true;
    if (draft.trim() === (value || '')) { setDraft(null); setBad(false); return true; }
    const done = onCommit(draft);
    setBad(!done); if (done) setDraft(null);
    return done;
  }
  function key(e) {
    if (e.key === 'Escape') { setDraft(null); setBad(false); return; }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const done = commit(); if (!done) return;
    const all = [...document.querySelectorAll('.tbox:not(:disabled)')], rest = all.slice(all.indexOf(e.currentTarget) + 1);
    // After A, O or similar there is no out time to type, so go on to the next person.
    rest.find(x => done === true || x.dataset.row !== row)?.focus();
  }
  return <input className={`tbox ${className}`} data-row={row} aria-label={label} aria-invalid={bad} autoComplete="off" disabled={disabled} placeholder={disabled ? '' : '--:--'} value={draft ?? value ?? ''} onFocus={e => e.target.select()} onChange={e => setDraft(e.target.value)} onBlur={commit} onKeyDown={key} />;
}
