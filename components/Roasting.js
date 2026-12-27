'use client';
import { useEffect, useMemo, useState } from 'react';
import { employedOn, isWorking } from '@/lib/pay.mjs';
import { cameStatus } from '@/lib/rules.mjs';
import { byName, num, STATUS } from '@/lib/format';
import { useRecord } from '@/lib/useRecord';
import { useApp, useRows } from './App';
import { useShell } from './Shell';
import { Pic, SyncInput } from './ui';
import DateBar from './DateBar';

export default function Roasting() {
  const { data } = useApp(), { date } = useShell(), rows = useRows('attendance', [date, date]);
  const records = useMemo(() => Object.fromEntries((rows || []).map(r => [r.staffId, r])), [rows]);
  if (!rows) return <><DateBar /><p>Loading…</p></>;
  const missing = s => { const r = records[s.id]; return r && isWorking(r.status) && !r.work?.length && (r.status === 'C' || cameStatus(s) === 'C') ? 0 : 1; };
  const people = data.staff.filter(s => (s.roasts && employedOn(s, date)) || records[s.id]?.work?.length).sort((a, b) => cameStatus(b).localeCompare(cameStatus(a)) * -1 || byName(a, b));
  const total = people.reduce((n, s) => n + (isWorking(records[s.id]?.status) ? records[s.id].work.reduce((t, w) => t + (+w.kg || 0), 0) : 0), 0);
  return <><DateBar />
    {!people.length ? <div className="card"><p>No roasting staff for this date. Roasting staff are chosen when a person is registered.</p></div> : <>
      <p className="soft">Total roasted: <b>{num(total)} kg</b></p>
      <div className="list">{people.map(s => <RoastCard key={`${date}_${s.id}`} s={s} date={date} saved={records[s.id]} missing={!missing(s)} />)}</div></>}
  </>;
}

const BLANK = { item: '', kg: '' }, full = lines => lines.filter(w => w.item && +w.kg > 0).map(w => ({ item: w.item, kg: +w.kg }));
function RoastCard({ s, date, saved, missing }) {
  const { data } = useApp(), { r, latest, locked, change, setStatus } = useRecord(s, date, saved), work = JSON.stringify(r.work);
  // A line is saved once it has both the item and the kg. Until then it stays only on this screen.
  const [lines, setLines] = useState(r.work.length ? r.work : [BLANK]);
  useEffect(() => { setLines(l => JSON.stringify(full(l)) === work ? l : JSON.parse(work).length ? JSON.parse(work) : [BLANK]); }, [work]);
  if (r.status === 'A' || r.status === 'O') return <section className="card" data-id={s.id}><div className="row between"><div className="row nowrap"><Pic s={s} /><h3>{s.name}</h3></div><small>{STATUS[r.status]}</small></div></section>;
  const put = next => {
    setLines(next.length ? next : [BLANK]);
    const w = full(next); if (JSON.stringify(w) === JSON.stringify(latest.current.work)) return;
    // Kg for contract staff also marks them as come. Wage staff must be marked in Attendance, since that decides their day's wage.
    change({ work: w, ...(!latest.current.status && cameStatus(s) === 'C' && w.length ? { status: 'C' } : {}) });
  };
  const setLine = (i, c) => put(lines.map((w, j) => j === i ? { ...w, ...c } : w)), half = lines.find(w => !!w.item !== +w.kg > 0);
  return (
    <section className={`card ${missing ? 'missing' : ''}`} data-id={s.id}>
      <div className="row between"><div className="row nowrap"><Pic s={s} /><h3>{s.name}</h3></div>{missing && <small className="warn">Roasting missing</small>}</div>
      <fieldset disabled={locked}>
        {lines.map((w, i) => <div className="kg" key={i}>
          <select aria-label="Item roasted" value={w.item} onChange={e => setLine(i, { item: e.target.value })}><option value="">Item</option>{data.items.filter(x => x.active !== false || x.id === w.item).sort(byName).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <SyncInput type="number" inputMode="decimal" min="0" step="any" placeholder="kg" aria-label="Kg roasted" wait={700} value={w.kg} onCommit={v => setLine(i, { kg: v === '' ? '' : Math.max(0, +v) })} />
          {lines.length > 1 || w.item || w.kg ? <button className="remove" aria-label="Remove item" onClick={() => put(lines.filter((_, j) => j !== i))}>×</button> : <span />}
        </div>)}
        {half && <p className="warn">{half.item ? 'Enter the kg to save this item.' : 'Choose the item to save this kg.'}</p>}
        {full(lines).length === lines.length && <button onClick={() => put([...lines, BLANK])}>Add another item</button>}
        {r.work.length > 0 && !r.status && <p className="warn">Not marked in Attendance yet, so this is not paid.</p>}
        {r.work.length > 0 && isWorking(r.status) && <div className="marks">
          <button className="m-C" aria-pressed={r.status === 'C'} onClick={() => setStatus('C')}>Only roasting</button>
          <button className="m-P" aria-pressed={r.status !== 'C'} onClick={() => r.status === 'C' && setStatus('P')}>{r.status === 'H' ? 'Half day + roasting' : 'Daily work + roasting'}</button></div>}
      </fieldset>
      {locked && <small>This month is paid and closed.</small>}
    </section>
  );
}
