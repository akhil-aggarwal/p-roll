'use client';
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { addDays } from '@/lib/pay.mjs';
import { attendanceAlerts } from '@/lib/alerts.mjs';
import { lastLock, openMonth, position } from '@/lib/ledger.mjs';
import { rulesOn } from '@/lib/rules.mjs';
import { nowTime } from '@/lib/time.mjs';
import { today } from '@/lib/format';
import { useApp, useRows } from './App';
import { Icon } from './icons';
import Home from './Home';
import Attendance from './Attendance';
import Roasting from './Roasting';
import Payments from './Payments';
import Alerts from './Alerts';
import More from './More';
import Salary from './Salary';
import Staff from './Staff';
import Rates from './Rates';
import Settings from './Settings';

const Ctx = createContext(null);
export const useShell = () => useContext(Ctx);
const PAGES = { home: Home, day: Attendance, roast: Roasting, pay: Payments, alerts: Alerts, more: More, salary: Salary, staff: Staff, rates: Rates, settings: Settings };
const NAV = {
  owner: [['home', 'Home', 'home'], ['day', 'Attendance', 'day'], ['pay', 'Payments', 'money'], ['alerts', 'Alerts', 'bell'], ['more', 'More', 'more']],
  staff: [['day', 'Attendance', 'day'], ['roast', 'Roasting', 'roast'], ['pay', 'Payments', 'money'], ['alerts', 'Alerts', 'bell']],
};
const UNDER_MORE = ['roast', 'salary', 'staff', 'rates', 'settings'];

export default function Shell() {
  const { store, owner, toast } = useApp(), [start, setStart] = useState(null);
  // The first day anything was marked. Days before that are not "unmarked".
  useEffect(() => { let on = true; store.first('attendance').then(d => on && setStart(d || today())).catch(e => { console.error(e); toast('Could not load attendance: ' + e.message); }); return () => { on = false; }; }, [store, toast]);
  if (!start) return <main><p>Loading…</p></main>;
  return owner ? <OwnerShell start={start} /> : <Frame start={start} />;
}

// Works out where everyone stands with money. Only owners' screens load this.
function OwnerShell({ start }) {
  const { data, cfg, find } = useApp(), t = today();
  const from = data.staff.map(s => openMonth({ staff: s, lock: lastLock(data.locks, s.id), start, today: t })).sort()[0] || t.slice(0, 7);
  const records = useRows('attendance', [from + '-01', t]), payments = useRows('payments', { settled: '' }), warnings = useRows('warnings', { checked: false });
  const money = useMemo(() => {
    if (!records || !payments) return null;
    const rates = Object.fromEntries(data.itemRates.map(x => [x.id, x.rates])), by = {}, pays = {};
    records.forEach(r => (by[r.staffId] ||= []).push(r)); payments.forEach(p => (pays[p.staffId] ||= []).push(p));
    return Object.fromEntries(data.staff.map(s => [s.id, position({ staff: s, terms: find('pay', s.id)?.terms, records: by[s.id], rates, shares: Object.fromEntries(data.shares.filter(x => x.staffId === s.id).map(x => [x.key, x.pct])), payments: pays[s.id], lock: lastLock(data.locks, s.id), opening: find('opening', s.id)?.balance || 0, start, today: t, cfg })]));
  }, [records, payments, data, start, t]);
  return <Frame start={start} money={money} warnings={warnings || []} />;
}

function Frame({ start, money, warnings = [] }) {
  const { data, cfg, owner, toast, isLocked } = useApp(), role = owner ? 'owner' : 'staff';
  const [page, setPage] = useState(NAV[role][0][0]), [date, setDate] = useState(today), [only, setOnly] = useState(''), [, tick] = useState(0);
  const t = today(), from = [start, addDays(t, -14)].sort()[1], recent = useRows('attendance', [from, t]), requests = useRows('requests', { state: 'waiting' });
  useEffect(() => { const i = setInterval(() => tick(n => n + 1), 60000); return () => clearInterval(i); }, []);

  // A phone left open overnight moves on to the new day, so a tap never lands on yesterday.
  const seen = useRef(t), newDay = () => { if (seen.current !== today()) { const old = seen.current; seen.current = today(); setDate(d => d === old ? today() : d); toast('A new day has started. Please tap again.'); } };
  const check = useRef(newDay);
  useEffect(() => { check.current = newDay; });
  useEffect(() => { const f = () => { if (!document.hidden) check.current(); }; document.addEventListener('visibilitychange', f); addEventListener('focus', f); return () => { document.removeEventListener('visibilitychange', f); removeEventListener('focus', f); }; }, []);

  const todo = recent ? attendanceAlerts({ staff: data.staff, records: recent, from, today: t, now: nowTime(), remindAt: rulesOn(cfg, t).remindAt, locked: isLocked }) : [];
  const count = todo.length + (owner ? warnings.length + (requests?.length || 0) : 0);
  const go = (p, o = {}) => { setPage(p); setOnly(o.only || ''); if (o.date) setDate(o.date > t ? t : o.date); scrollTo(0, 0); };
  const View = PAGES[page], active = owner && UNDER_MORE.includes(page) ? 'more' : page;

  return (
    <Ctx.Provider value={{ go, date, setDate: d => d && setDate(d > t ? t : d), newDay, only, setOnly, start, money, todo, warnings, requests: requests || [], recent, count }}>
      <nav aria-label="Screens">{NAV[role].map(([k, label, icon]) => <button key={k} aria-current={active === k ? 'page' : undefined} onClick={() => go(k)}><Icon name={icon} /><span>{label}</span>{k === 'alerts' && count > 0 && <em aria-label={`${count} new`}>{count}</em>}</button>)}</nav>
      <main>{owner && ['home', 'salary', 'pay'].includes(page) && !money ? <p>Loading…</p> : <View />}</main>
    </Ctx.Provider>
  );
}
