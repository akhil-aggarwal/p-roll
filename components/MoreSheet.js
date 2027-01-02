'use client';
import { hours, isWorking } from '@/lib/pay.mjs';
import { clock, nice, num, STATUS } from '@/lib/format';
import { useApp } from './App';
import { Modal, SyncInput } from './ui';

export default function MoreSheet({ s, date, rec: { r, plan, rule, short, change, setTimes, setStatus }, onClose }) {
  const { can, cfg, fixFor } = useApp(), waiting = fixFor(`${date}_${s.id}`), allow = can('fullDay'), kinds = Object.keys(STATUS).filter(k => k !== 'C' || s.roasts || r.status === 'C');
  return (
    <Modal onClose={onClose}><div className="stackup">
      <div><h2>{s.name}</h2><p className="soft">{nice(date)}, decided time {clock(plan.start)} to {clock(plan.end)}</p></div>
      {waiting ? <p className="alertbox calm">A change request for this entry is waiting for an owner.</p> : !can('fixes') && r.status && <small>Saved entries lock after {cfg.lockMins} minutes. After that, a change here is sent to the owners as a request.</small>}
      <div className="marks big3">{kinds.map(k => <button key={k} className={`m-${k}`} aria-pressed={r.status === k} onClick={() => setStatus(k)}>{STATUS[k]}</button>)}</div>
      {short && <p className="warn">Worked less than {rule.minMins / 60} hours, so there is no pay for this day. {allow ? 'Tap Present to allow the pay.' : 'Only an owner can allow it.'}</p>}
      {!short && ['late', 'early'].includes(r.auto) && <p className="warn">{r.auto === 'late' ? 'Came late' : 'Left early'}, so this is a half day. {allow ? 'Tap Present to allow a full day.' : 'Only an owner can make it a full day.'}</p>}
      {(!r.status || isWorking(r.status)) && <>
        <div className="times">{[['in', 'In time'], ['out', 'Out time']].map(([k, t]) => <label key={k}>{t}<SyncInput type="time" wait={900} value={r[k]} onCommit={v => setTimes({ [k]: v })} /></label>)}</div>
        {r.in && r.out && <small className="worked">{num(hours(r.in, r.out))} hours{r.out < r.in && ', ends next day'}</small>}
      </>}
      <div className="row">{/* Keeps the time box active until the tap is done, so saving it cannot move this button away. */}<button className="main grow" onMouseDown={e => e.preventDefault()} onClick={onClose}>Finish</button>
        {(r.status || r.in || r.out) && <button className="remove" onClick={() => { change({ status: '', auto: '', in: '', out: '' }, `${s.name}: cleared`); onClose(); }}>Clear</button>}</div>
    </div></Modal>
  );
}
