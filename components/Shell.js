'use client';
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { addDays } from '@/lib/pay.mjs';
import { attendanceAlerts } from '@/lib/alerts.mjs';
import { lastLock, openMonth, position } from '@/lib/ledger.mjs';
import { rulesOn } from '@/lib/rules.mjs';
import { nowTime } from '@/lib/time.mjs';
import { today } from '@/lib/format';
import { VERSION } from '@/lib/version';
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
import Accounts from './Accounts';
import ManagerRecord from './ManagerRecord';

export const offPayOf = (data, id) => Object.fromEntries((data.offpay || []).filter(x => x.staffId === id).map(x => [x.ym, x.days]));
const Ctx = createContext(null);
export const useShell = () => useContext(Ctx);
const PAGES = { home: Home, day: Attendance, roast: Roasting, pay: Payments, alerts: Alerts, more: More, salary: Salary, staff: Staff, rates: Rates, settings: Settings, accounts: Accounts, record: ManagerRecord };
const navFor = (owner, can) => [
  owner && ['home', 'Home', 'home'], can('att_view') && ['day', 'Attendance', 'day'], !owner && can('att_view') && ['roast', 'Roasting', 'roast'],
  can('pay_view') && ['pay', 'Payments', 'money'], ['att_view', 'sal_view', 'over'].some(can) && ['alerts', 'Alerts', 'bell'],
  ['sal_view', 'staff_view', 'rates_view', 'sheet', 'record', 'settings'].some(can) && ['more', 'More', 'more'],
].filter(Boolean);

export default function Shell() {
  const { store, can, toast } = useApp(), [start, setStart] = useState(null);
  // The first day anything was marked. Days before that are not "unmarked".
  const sees = ['att_view', 'sal_view', 'sheet'].some(can);
  useEffect(() => { let on = true; if (!sees) { setStart(today()); return; } store.first('attendance').then(d => on && setStart(d || today())).catch(e => { console.error(e); toast('Could not load attendance: ' + e.message); }); return () => { on = false; }; }, [store, toast, sees]);
  if (!start) return <main><p>Loading…</p></main>;
  return can('sal_view') ? <OwnerShell start={start} /> : <Frame start={start} />;
}

// Works out where everyone stands with money. Loaded only for people who may see salaries.
function OwnerShell({ start }) {
  const { data, cfg, find, can } = useApp(), t = today();
  const from = data.staff.map(s => openMonth({ staff: s, lock: lastLock(data.locks, s.id), start, today: t })).sort()[0] || t.slice(0, 7);
  const records = useRows('attendance', [from + '-01', t]), payments = useRows('payments', { settled: '' }), warnings = useRows('warnings', can('over') ? { checked: false } : null), paylog = useRows('paylog', can('over') ? { checked: false } : null);
  const money = useMemo(() => {
    if (!records || !payments) return null;
    const rates = Object.fromEntries(data.itemRates.map(x => [x.id, x.rates])), by = {}, pays = {};
    records.forEach(r => (by[r.staffId] ||= []).push(r)); payments.forEach(p => (pays[p.staffId] ||= []).push(p));
    return Object.fromEntries(data.staff.map(s => [s.id, position({ staff: s, terms: find('pay', s.id)?.terms, records: by[s.id], rates, offPay: offPayOf(data, s.id), payments: pays[s.id], lock: lastLock(data.locks, s.id), opening: find('opening', s.id)?.balance || 0, start, today: t, cfg })]));
  }, [records, payments, data, start, t]);
  return <Frame start={start} money={money} warnings={warnings || []} paylog={paylog || []} />;
}

function Frame({ start, money, warnings = [], paylog = [] }) {
  const { data, cfg, owner, can, find, toast, isLocked, isAllowed, store, user } = useApp(), nav = navFor(owner, can);
  const [page, setPage] = useState(() => new URLSearchParams(location.search).get('go') === 'alerts' && nav.some(n => n[0] === 'alerts') ? 'alerts' : nav[0]?.[0]), [date, setDate] = useState(today), [only, setOnly] = useState(''), [, tick] = useState(0);
  const t = today(), from = [start, addDays(t, -45)].sort()[1], recent = useRows('attendance', can('att_view') || can('sal_view') ? [from, t] : null), requests = useRows('requests', can('pay_view') ? { state: 'waiting' } : null);
  useEffect(() => { const i = setInterval(() => tick(n => n + 1), 60000); return () => clearInterval(i); }, []);

  // A phone left open overnight moves on to the new day, so a tap never lands on yesterday.
  const seen = useRef(t), newDay = () => { if (seen.current !== today()) { const old = seen.current; seen.current = today(); setDate(d => d === old ? today() : d); toast('A new day has started. Please tap again.'); } };
  const check = useRef(newDay);
  useEffect(() => { check.current = newDay; });
  useEffect(() => { const f = () => { if (!document.hidden) check.current(); }; document.addEventListener('visibilitychange', f); addEventListener('focus', f); return () => { document.removeEventListener('visibilitychange', f); removeEventListener('focus', f); }; }, []);

  const noPay = can('sal_view') ? data.staff.filter(s => !s.left && !find('pay', s.id)?.terms?.length) : [];
  // Finishing a day is the managers' job, so owners are told only about days nobody marked.
  const all = recent && can('att_view') ? attendanceAlerts({ staff: data.staff, records: recent, from, today: t, now: nowTime(), remindAt: rulesOn(cfg, t).remindAt, locked: isLocked, allowed: isAllowed }) : [], todo = all.filter(a => a.kind !== 'unmarked' ? !owner && can('att_edit') : owner || a.date >= addDays(t, -cfg.editDays));
  const offAsks = can('offwork') ? (data.offwork || []).filter(x => x.state === 'waiting') : [];
  const fixes = can('fixes') ? data.fixes || [] : [];
  const count = todo.length + offAsks.length + fixes.length + (noPay.length ? 1 : 0) + (can('over') ? warnings.length + paylog.length + (requests?.length || 0) : 0);
  // A tapped notification opens Alerts, also when the app is already open.
  useEffect(() => { const sw = navigator.serviceWorker, f = e => { if (e.data?.go === 'alerts') setPage('alerts'); }; sw?.addEventListener('message', f); if (location.search.includes('go=')) history.replaceState(null, '', location.pathname); return () => sw?.removeEventListener('message', f); }, []);
  // A request made without internet reaches the approvers once it has been sent.
  const waiting = [...(data.fixes || []).map(x => ['fixes', x]), ...(data.offwork || []).map(x => ['offwork', x])].filter(([, x]) => x.by === user.uid && x.state === 'waiting' && !x.told && Date.now() - Date.parse(x.at) > 60000).map(([k, x]) => `${k}/${x.id}`).join();
  useEffect(() => { if (waiting && navigator.onLine) waiting.split(',').forEach(x => store.notify(...x.split('/'))); }, [waiting, store]);
  const go = (p, o = {}) => { setPage(p); setOnly(o.only || ''); if (o.date) setDate(o.date > t ? t : o.date); scrollTo(0, 0); };
  const View = PAGES[page], active = nav.some(n => n[0] === page) ? page : 'more';
  if (!View) return <main><div className="card"><h2>Nothing to show yet</h2><p>An owner has not given this account any permission. Ask them to open More, Accounts.</p></div></main>;

  return (
    <Ctx.Provider value={{ go, date, setDate: d => d && setDate(d > t ? t : d), newDay, only, setOnly, start, money, todo, warnings, requests: requests || [], recent, count, noPay, offAsks, fixes, paylog }}>
      <nav aria-label="Screens">{nav.map(([k, label, icon]) => <button key={k} aria-current={active === k ? 'page' : undefined} onClick={() => go(k)}><Icon name={icon} /><span>{label}</span>{k === 'alerts' && count > 0 && <em aria-label={`${count} new`}>{count}</em>}</button>)}</nav>
      <main>{can('sal_view') && ['home', 'salary', 'pay'].includes(page) && !money ? <p>Loading…</p> : <View />}<p className="version">P-ROLL version {VERSION}</p></main>
    </Ctx.Provider>
  );
}
