'use client';
import { today, nice, clock } from '@/lib/format';
import { useRecord } from '@/lib/useRecord';
import { useApp } from './App';
import { useShell } from './Shell';
import { Pic } from './ui';

// Unfinished earlier days. It stays until every one is filled.
export default function MustFinish() {
  const { todo, recent } = useShell(), items = todo.filter(a => a.kind !== 'unmarked' && a.date < today()).flatMap(a => a.people.map(s => ({ s, date: a.date, kind: a.kind, r: recent.find(r => r.staffId === s.id && r.date === a.date) })));
  if (!items.length) return null;
  return <section className="card must"><div><h3>Must finish ({items.length})</h3><small>Their pay is on hold, and you cannot give them money until this is filled.</small></div>
    {items.map(x => <Item key={`${x.date}_${x.s.id}`} {...x} />)}</section>;
}

function Item({ s, date, kind, r: saved }) {
  const { toast } = useApp(), { go } = useShell(), { r, setTimes } = useRecord(s, date, saved);
  function save(e) {
    e.preventDefault();
    if (setTimes({ out: e.currentTarget.elements.out.value })) toast(`${s.name}: finished for ${nice(date)}`);
  }
  return <form className="mustrow" onSubmit={save}><Pic s={s} />
    <span className="grow"><b>{s.name}</b><small>{nice(date)}{r.in && `, in ${clock(r.in)}`}</small></span>
    {kind === 'noWork' ? <button type="button" onClick={() => go('roast', { date })}>Enter roasting</button> : r.in ? <><input type="time" name="out" required aria-label={`${s.name} out time`} /><button className="main">Save</button></> : <button type="button" onClick={() => go('day', { date, only: 'noOut' })}>Enter times</button>}
  </form>;
}
