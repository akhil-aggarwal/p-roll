'use client';
import { useState } from 'react';
import { isMixed, isWorking, monthDates } from '@/lib/pay.mjs';
import { nextMonth, prevMonth, ymOf } from '@/lib/ledger.mjs';
import { monthName, nice, today, when } from '@/lib/format';
import { useApp, useRows } from './App';
import { useShell } from './Shell';
import { said as words } from './Ask';

// For owners to look at when they want. Nothing here sends an alert.
export default function ManagerRecord() {
  const { find } = useApp(), { start } = useShell(), now = ymOf(today()), [ym, setYm] = useState(now), [open, setOpen] = useState(''), range = [ym + '-01', monthDates(ym).at(-1)];
  const rows = useRows('attendance', range), changes = useRows('history', range), name = id => find('staff', id)?.name || 'Removed person', people = {}, said = x => words(x, id => find('items', id)?.name || 'Item');
  const of = n => people[n || 'Unknown'] ||= { pending: [], late: [], changed: [] };
  for (const r of rows || []) {
    if (!isWorking(r.status) || r.date >= today()) continue;
    const who = of(r.inName || r.byName), noOut = !r.in || !r.out, noWork = isMixed(r) && !r.spells?.length || r.status === 'C' && !noOut && !r.work?.length && !r.none;
    if (noOut || noWork) who.pending.push({ k: r.id, r, text: noOut ? 'Out time missing' : 'Roasting missing' });
    else if (r.outLate || r.workLate) who.late.push({ k: r.id, r, text: [r.outLate && `Out time filled ${when(r.outLate)} by ${r.outName}`, r.workLate && `Roasting filled ${when(r.workLate)} by ${r.workName}`].filter(Boolean).join('. ') });
  }
  for (const h of changes || []) of(h.askedBy || h.byName).changed.push({ k: h.id, r: h, text: `${when(h.at)}: ${said(h.before)} changed to ${said(h.after)}${h.askedBy ? `. Approved by ${h.byName}. Reason: ${h.reason}` : ''}` });
  const list = Object.entries(people).sort((a, b) => b[1].pending.length - a[1].pending.length || b[1].late.length - a[1].late.length);
  return <>
    <div className="row nowrap"><button aria-label="Previous month" disabled={ym <= ymOf(start)} onClick={() => setYm(prevMonth(ym))}>‹</button><h2 className="grow" style={{ textAlign: 'center' }}>{monthName(ym)}</h2><button aria-label="Next month" disabled={ym >= now} onClick={() => setYm(nextMonth(ym))}>›</button></div>
    {!rows || !changes ? <p>Loading…</p> : !list.length ? <p className="soft">Nothing marked this month.</p> : list.map(([n, x]) => <section className="card" key={n}><h3>{n}</h3>
      <div className="tiles rec">{[['pending', 'Not finished', 'absent'], ['late', 'Finished late', 'half'], ['changed', 'Changed', 'blue']].map(([k, t, c]) => <button key={k} className={c} aria-pressed={open === n + k} disabled={!x[k].length} onClick={() => setOpen(open === n + k ? '' : n + k)}><b>{x[k].length}</b><span>{t}</span></button>)}</div>
      {['pending', 'late', 'changed'].filter(k => open === n + k).map(k => <div key={k}>{[...x[k]].sort((a, b) => a.r.date < b.r.date ? 1 : -1).slice(0, 100).map(i => <div className="payrow" key={i.k}><span className="grow"><b>{name(i.r.staffId)}, {nice(i.r.date)}</b><small>{i.text}</small></span></div>)}</div>)}</section>)}
    <small>&quot;Not finished&quot; and &quot;Finished late&quot; count for the person who marked the In time. &quot;Changed&quot; counts for the person who made the change.</small>
  </>;
}
