'use client';
import { useState } from 'react';
import { monthDates } from '@/lib/pay.mjs';
import { nextMonth, prevMonth, ymOf } from '@/lib/ledger.mjs';
import { rulesOn } from '@/lib/rules.mjs';
import { byName, monthName, num, rs, saveFile, today } from '@/lib/format';
import { useApp, useRows } from './App';
import { useShell } from './Shell';
import { MoneyBar, Pic, UnitChips } from './ui';
import PersonMonth, { daysText } from './PersonMonth';

export default function Salary() {
  const { data, cfg, unit, toast } = useApp(), { money, start } = useShell(), now = ymOf(today()), keepPct = rulesOn(cfg, today()).keepPct;
  // Until everyone is paid, the screen opens on the month that is being settled.
  const [ym, setYm] = useState(() => data.staff.some(s => money[s.id].months[0]?.ym < now) ? prevMonth(now) : now), [person, setPerson] = useState('');
  const slips = useRows('slips', { ym }), last = monthDates(ym).at(-1);
  const people = !slips ? [] : data.staff.filter(s => (!unit || s.unit === unit) && (!s.joined || s.joined <= last) && (!s.left || s.left >= ym + '-01')).sort(byName).map(s => { const slip = slips.find(x => x.staffId === s.id); return { s, slip, m: slip || money[s.id].months.find(x => x.ym === ym) }; }).filter(x => x.m);
  const open = people.filter(x => !x.slip), left = open.reduce((n, x) => n + Math.max(0, x.m.left), 0), unmarked = open.reduce((n, x) => n + x.m.p.unmarked, 0), given = people.reduce((n, x) => n + x.m.payments.reduce((a, p) => a + p.used, 0), 0);

  async function exportPay() {
    // A cell starting with = + - @ could run as a formula in Excel, so it is made plain text.
    const cell = v => { v = String(v); if (/^[=+@\t\r]/.test(v) || (/^-/.test(v) && isNaN(v))) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; }, two = n => Math.round(n * 100) / 100;
    const rows = [['Name', 'Unit', 'Present', 'Half day', 'Too short, no pay', 'On hold', 'Contract days', 'Absent', 'Off', 'Hours', 'Kg', 'Wages', 'Contract', 'Off days worked', 'Cut for offs', 'Extra taken earlier', 'Total', 'Given', 'Left to pay', 'Status'],
      ...people.map(({ s, m, slip }) => [s.name, s.unit, m.p.present, m.p.half, m.p.short || 0, m.p.hold || 0, m.p.contractDays, m.p.absent, m.p.off, two(m.p.hours), two(m.p.kg), two(m.p.wage), two(m.p.contract), two(m.p.extra || 0), two(m.p.deduction), m.opening, m.due, m.payments.reduce((n, p) => n + p.used, 0), slip ? 0 : Math.max(0, m.left), slip ? 'Paid' : 'Open'])];
    try { await saveFile(`salary-${ym}.csv`, new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })); } catch (e) { toast('Not downloaded: ' + (e.message || e.code)); }
  }
  return <>
    <div className="row nowrap"><button aria-label="Previous month" disabled={ym <= ymOf(start)} onClick={() => setYm(prevMonth(ym))}>‹</button><h2 className="grow" style={{ textAlign: 'center' }}>{monthName(ym)}</h2><button aria-label="Next month" disabled={ym >= now} onClick={() => setYm(nextMonth(ym))}>›</button></div>
    <UnitChips />
    {!slips ? <p>Loading…</p> : <>
      <div className="tiles three"><p className="violet"><b>{rs(left)}</b><span>Left to pay{ym === now && ' so far'}</span></p><p className="blue"><b>{rs(given)}</b><span>Given</span></p><p className="came"><b>{people.length - open.length} of {people.length}</b><span>Paid and closed</span></p></div>
      {unmarked > 0 && <p className="warn">{unmarked} staff days are not marked, so they are not paid.</p>}
      <div className="list">{people.map(({ s, m, slip }) => <button key={s.id} className="moneyrow" onClick={() => setPerson(s.id)}><Pic s={s} /><span className="grow"><span className="row between nowrap"><b>{s.name}</b>{slip ? <span className="tag ok">Paid</span> : <b className="money">{rs(Math.max(0, m.left))}</b>}</span>
        <small>{daysText(m.p)}{m.p.kg > 0 && `, ${num(m.p.kg)} kg`}</small>{!slip && <MoneyBar earned={m.due} paid={m.taken + (m.extra || 0)} keepPct={keepPct} text={false} />}{!slip && m.p.askOffs > 0 && <small className="warn">{num(m.p.askOffs)} unused {m.p.askOffs === 1 ? 'off' : 'offs'}: decide the pay</small>}{!slip && m.p.issues.length > 0 && <small className="warn">{m.p.issues.length} to check</small>}</span></button>)}
        {!people.length && <p className="soft">No staff for this month.</p>}</div>
      {people.length > 0 && <button className="excel" onClick={exportPay}>Download for Excel</button>}
    </>}
    {person && <PersonMonth id={person} ym={ym} onClose={() => setPerson('')} />}
  </>;
}
