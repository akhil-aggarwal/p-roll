'use client';
import { useState } from 'react';
import { employedOn, isWorking } from '@/lib/pay.mjs';
import { rulesOn } from '@/lib/rules.mjs';
import { isTrial } from '@/lib/store';
import { byName, nice, rs, today } from '@/lib/format';
import { useApp, useRows } from './App';
import { useShell } from './Shell';
import { MoneyBar, Pic } from './ui';
import GiveMoney from './GiveMoney';
import PersonMonth from './PersonMonth';

export default function Home() {
  const { data, cfg } = useApp(), { go, money, recent, warnings, requests, todo, noPay, offAsks, fixes } = useShell(), t = today();
  const [give, setGive] = useState(false), [person, setPerson] = useState(''), given = useRows('payments', [t, t]) || [];
  const staff = data.staff.filter(s => employedOn(s, t)), marked = (recent || []).filter(r => r.date === t && staff.some(s => s.id === r.staffId));
  const came = marked.filter(r => isWorking(r.status)).length, left = Object.values(money).reduce((n, m) => n + Math.max(0, m.balance), 0), keepPct = rulesOn(cfg, t).keepPct;
  const news = warnings.length + requests.length, share = m => m.earned > 0 ? m.paid / m.earned : m.paid > 0 ? 9 : 0;
  const people = data.staff.filter(s => money[s.id].paid > 0).sort((a, b) => share(money[b.id]) - share(money[a.id]) || byName(a, b));
  return <>
    <h2>{nice(t)}</h2>
    <div className="tiles home">
      <button className="came" onClick={() => go('day', { date: t })}><b>{came} <small>of {staff.length}</small></b><span>Came today</span></button>
      <button className="blue" onClick={() => go('pay')}><b>{rs(given.reduce((n, p) => n + p.amount, 0))}</b><span>Given today</span></button>
      <button className="violet" onClick={() => go('salary')}><b>{rs(left)}</b><span>Left to pay so far</span></button>
      <button className={news ? 'absent' : 'open'} onClick={() => go('alerts')}><b>{news}</b><span>Money warnings</span></button>
    </div>
    {noPay.length > 0 && <button className="note urgent" onClick={() => go('staff')}><b>Set pay for {noPay.length === 1 ? noPay[0].name : `${noPay.length} new people`}</b><br />{noPay.length > 1 && `${noPay.slice(0, 5).map(s => s.name).join(', ')}${noPay.length > 5 ? ` and ${noPay.length - 5} more` : ''}. `}Nothing is earned until an owner sets it.</button>}
    {todo.length > 0 && <button className="note" onClick={() => go('alerts')}>{todo.length} attendance {todo.length === 1 ? 'reminder' : 'reminders'} to finish</button>}
    {offAsks.length > 0 && <button className="note urgent" onClick={() => go('alerts')}><b>{offAsks.length === 1 ? '1 person is' : `${offAsks.length} people are`} waiting for permission to work on an off day</b></button>}
    {fixes.length > 0 && <button className="note urgent" onClick={() => go('alerts')}><b>{fixes.length === 1 ? '1 change request is' : `${fixes.length} change requests are`} waiting for you</b></button>}
    <button className="main bigbtn" onClick={() => setGive(true)}>Give money</button>
    {isTrial && <small>Sample staff and payments. Your trial entries stay in this browser only.</small>}
    <div className="row between"><h3>Money taken</h3><small>The line marks your {100 - keepPct}% limit</small></div>
    <div className="list">{people.map(s => <button key={s.id} className="moneyrow" onClick={() => setPerson(s.id)}><Pic s={s} /><span className="grow"><b>{s.name}</b><MoneyBar {...money[s.id]} keepPct={keepPct} /></span></button>)}
      {!people.length && <p className="soft">Nobody has taken money yet.</p>}</div>
    {give && <GiveMoney onClose={() => setGive(false)} />}
    {person && <PersonMonth id={person} onClose={() => setPerson('')} />}
  </>;
}
