'use client';
import { useEffect, useMemo, useState } from 'react';
import { employedOn, hours, isMixed, isWorking, roastHours, spellProblem } from '@/lib/pay.mjs';
import { cameStatus, judge } from '@/lib/rules.mjs';
import { byName, clock, num, STATUS } from '@/lib/format';
import { useRecord } from '@/lib/useRecord';
import { useApp, useRows } from './App';
import { useShell } from './Shell';
import { Pic, SyncInput } from './ui';
import DateBar from './DateBar';

export default function Roasting() {
  const { data } = useApp(), { date } = useShell(), rows = useRows('attendance', [date, date]);
  const records = useMemo(() => Object.fromEntries((rows || []).map(r => [r.staffId, r])), [rows]);
  if (!rows) return <><DateBar /><p>Loading…</p></>;
  const missing = s => { const r = records[s.id]; return r && isMixed(r) && !r.spells?.length || r?.status === 'C' && r.in && r.out && !r.work?.length && !r.none ? 0 : 1; };
  const people = data.staff.filter(s => (s.roasts && employedOn(s, date)) || records[s.id]?.work?.length).sort((a, b) => cameStatus(b).localeCompare(cameStatus(a)) * -1 || byName(a, b));
  const total = people.reduce((n, s) => n + (isWorking(records[s.id]?.status) ? records[s.id].work.reduce((t, w) => t + (+w.kg || 0), 0) : 0), 0);
  return <><DateBar />
    {!people.length ? <div className="card"><p>No roasting staff for this date. Roasting staff are chosen when a person is registered.</p></div> : <>
      <p className="soft">Total roasted: <b>{num(total)} kg</b></p>
      <div className="list">{people.map(s => <RoastCard key={`${date}_${s.id}`} s={s} date={date} saved={records[s.id]} missing={!missing(s)} />)}</div></>}
  </>;
}

const BLANK = { item: '', kg: '' }, SPELL = { from: '', to: '' }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const full = lines => lines.filter(w => w.item && +w.kg > 0).map(w => ({ item: w.item, kg: +w.kg })), whole = list => list.filter(x => x.from && x.to).map(x => ({ from: x.from, to: x.to }));
function RoastCard({ s, date, saved, missing }) {
  const { data, can, cfg } = useApp(), { r, latest, plan, rule, old, off, viewOnly, locked, change } = useRecord(s, date, saved);
  // Nothing is saved until the item and kg are there and, for someone who also did factory work, the roasting times.
  const [lines, setLines] = useState(r.work.length ? r.work : [BLANK]), [spells, setSpells] = useState(r.spells.length ? r.spells : [SPELL]), [want, setWant] = useState(null);
  const work = JSON.stringify(r.work), times = JSON.stringify(r.spells);
  useEffect(() => { setLines(l => JSON.stringify(full(l)) === work ? l : JSON.parse(work).length ? JSON.parse(work) : [BLANK]); }, [work]);
  useEffect(() => { setSpells(l => JSON.stringify(whole(l)) === times || times === '[]' ? l : JSON.parse(times)); }, [times]);
  useEffect(() => { setWant(null); }, [r.status]);
  const top = <div className="row between"><div className="row nowrap"><Pic s={s} /><h3>{s.name}</h3></div>{r.status === 'A' || r.status === 'O' || (off && !r.status) ? <small>{STATUS[r.status] || 'Weekly off'}</small> : missing && <small className="warn">Roasting missing</small>}</div>;
  if (r.status === 'A' || r.status === 'O' || (off && !r.status)) return <section className="card" data-id={s.id}>{top}</section>;
  if (!r.in && !r.work.length) return <section className="card" data-id={s.id}>{top}<p className="soft">Mark In under Attendance first.</p></section>;

  const mixed = (want || (r.status || cameStatus(s))) !== 'C';
  function save(l, t, both) {
    const now = latest.current, w = full(l), x = whole(t), kind = now.status ? both ? now.status === 'C' ? 'P' : now.status : 'C' : '';
    if (w.length && both && (!x.length || x.length < t.filter(y => y.from || y.to).length)) return;
    const next = { work: w, spells: w.length && both ? x : [], status: kind, auto: kind === 'C' ? '' : now.auto, none: w.length ? false : now.none };
    if (kind && !old) Object.assign(next, judge(s, { ...now, ...next }, rule, plan));
    if (Object.keys(next).every(k => same(next[k], now[k]))) return;
    // While a request waits for an owner, the card shows what is really saved.
    if (change(next, `${s.name}: roasting saved`) === 'ask') { setLines(now.work.length ? now.work : [BLANK]); setSpells(now.spells.length ? now.spells : [SPELL]); setWant(null); }
  }
  const put = l => { const n = l.length ? l : [BLANK]; setLines(n); }, putTime = t => { const n = t.length ? t : [SPELL]; setSpells(n); };
  const setLine = (i, c) => put(lines.map((w, j) => j === i ? { ...w, ...c } : w)), setSpell = (i, c) => putTime(spells.map((x, j) => j === i ? { ...x, ...c } : x));
  const half = lines.find(w => !!w.item !== +w.kg > 0), ready = full(lines).length > 0, noTime = mixed && ready && (!whole(spells).length || spells.some(x => !x.from !== !x.to));
  const wrong = mixed && ready && !noTime && spellProblem({ ...r, spells: whole(spells) }), roasted = roastHours(r.spells);
  const draft = !same(full(lines), r.work) || (ready && (mixed ? !same(whole(spells), r.spells) : r.status === 'P' || r.status === 'H')) || (ready && mixed && r.status === 'C'), bare = !ready && r.work.length > 0;
  return (
    <section className={`card ${missing ? 'missing' : ''}`} data-id={s.id}>{top}
      <small>In {clock(r.in) || 'not marked'}{r.out && `, out ${clock(r.out)}`}</small>
      <fieldset disabled={locked}>
        <div className="marks">
          <button className="m-C" aria-pressed={!mixed} onClick={() => { setWant('C'); }}>Only roasting</button>
          <button className="m-P" aria-pressed={mixed} onClick={() => { setWant('P'); }}>Factory work + roasting</button></div>
        {lines.map((w, i) => <div className="kg" key={i}>
          <select aria-label="Item roasted" value={w.item} onChange={e => setLine(i, { item: e.target.value })}><option value="">Item</option>{data.items.filter(x => x.active !== false || x.id === w.item).sort(byName).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <SyncInput type="number" inputMode="decimal" min="0" step="any" placeholder="kg" aria-label="Kg roasted" value={w.kg} onCommit={v => setLine(i, { kg: v === '' ? '' : Math.max(0, +v) })} />
          {lines.length > 1 || w.item || w.kg ? <button className="remove" aria-label="Remove item" onClick={() => put(lines.filter((_, j) => j !== i))}>×</button> : <span />}
        </div>)}
        {half && <p className="warn">{half.item ? 'Enter the kg to save this item.' : 'Choose the item to save this kg.'}</p>}
        {full(lines).length === lines.length && <button onClick={() => put([...lines, BLANK])}>Add another item</button>}
        {mixed && spells.map((x, i) => <div className="kg spell" key={i}>
          <label>Roasting from<SyncInput type="time" value={x.from} onCommit={v => setSpell(i, { from: v })} /></label><label>Roasting to<SyncInput type="time" value={x.to} onCommit={v => setSpell(i, { to: v })} /></label>
          {spells.length > 1 ? <button className="remove" aria-label="Remove roasting time" onClick={() => putTime(spells.filter((_, j) => j !== i))}>×</button> : <span />}</div>)}
        {noTime && <p className="warn">Enter the time roasting started and ended.</p>}
        {wrong && <p className="warn">Cannot be saved. The {wrong}.</p>}
        {mixed && r.spells.length > 0 && whole(spells).length === spells.length && <button onClick={() => setSpells([...spells, SPELL])}>Roasted again later: add time</button>}
        {mixed && !draft && !noTime && !wrong && roasted > 0 && r.out && <p className="left all">{num(Math.max(0, hours(r.in, r.out) - roasted))} factory hours, {num(roasted)} roasting hours</p>}
        {draft && (ready || bare) && <button className="main" disabled={!!half || noTime || !!wrong} onClick={() => save(lines, spells, mixed)}>{bare ? 'Remove roasting' : 'Save roasting'}</button>}
        {draft && ready && !half && !noTime && !wrong && !can('fixes') && <small>Check the kg first. It locks {cfg.lockMins} minutes after saving.</small>}
        {r.none && <p className="left all">No roasting done this day</p>}
        {missing && !lines.some(w => w.item || w.kg) && <button onClick={() => change({ none: true }, `${s.name}: no roasting this day`)}>No roasting done</button>}
      </fieldset>
      {locked && <small>{viewOnly ? 'You can only view roasting.' : 'This month is paid and closed.'}</small>}
    </section>
  );
}
