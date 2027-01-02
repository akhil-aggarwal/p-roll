'use client';
import { useEffect, useState } from 'react';
import { at, monthDates, offDayOn } from '@/lib/pay.mjs';
import { closeMonth, closeProblem, lastLock, prevMonth, ymOf } from '@/lib/ledger.mjs';
import { rulesOn } from '@/lib/rules.mjs';
import { SLIP_CSS, slipHTML } from '@/lib/slip.mjs';
import { clock, dateOf, monthName, nice, num, rs, saveFile, STATUS, today, TYPES, uid, WEEKDAYS, when } from '@/lib/format';
import { useApp, useRows } from './App';
import { useShell } from './Shell';
import { Icon } from './icons';
import { Modal, MoneyBar, Pic } from './ui';
import GiveMoney from './GiveMoney';
import { EditPayment } from './Payments';

export const daysText = p => [p.present && `${p.present} present`, p.half && `${p.half} half`, p.short && `${p.short} too short`, p.hold && `${p.hold} on hold`, p.contractDays && `${p.contractDays} contract`, p.absent && `${p.absent} absent`, p.off && `${p.off} off`].filter(Boolean).join(', ') || 'No attendance';

export default function PersonMonth({ id, ym = today().slice(0, 7), onClose }) {
  const { store, user, can, data, cfg, find, batch, toast, failed } = useApp(), { money, go } = useShell(), s = find('staff', id), pos = money[id];
  const slips = useRows('slips', { ym }), slip = slips?.find(x => x.staffId === id), open = pos.months.find(x => x.ym === ym), m = slip || open;
  const first = ym + '-01', last = monthDates(ym).at(-1), history = useRows('history', can('record') ? [first, last] : null) || [];
  const [day, setDay] = useState(''), [give, setGive] = useState(false), [edit, setEdit] = useState(null), [sure, setSure] = useState(''), [remark, setRemark] = useState('');
  useEffect(() => { let on = true; store.get('remarks', `${ym}_${id}`).then(x => on && setRemark(x?.text || '')).catch(() => {}); return () => { on = false; }; }, [store, ym, id]);
  if (!slips) return <Modal onClose={onClose}><p>Loading…</p></Modal>;
  if (!m) return <Modal onClose={onClose}><div className="stackup"><h2>{s.name}</h2><p>No record for {monthName(ym)}.</p><button className="main" onClick={onClose}>Close</button></div></Modal>;

  const { p } = m, t = at(find('pay', id)?.terms, last), pay = t ? `${TYPES[t.type]}${+t.rate ? ` ₹${num(+t.rate)}` : ''}${t.type === 'monthly' ? `, ${t.offs || 0} offs` : ''}${offDayOn(s, last) >= 0 ? `, ${WEEKDAYS[offDayOn(s, last)]} off` : ''}` : 'No salary set';
  const isFirst = pos.months[0]?.ym === ym, why = slip ? '' : !isFirst ? `Close ${monthName(pos.months[0].ym)} first.` : closeProblem(pos, today()), canOpen = slip && lastLock(data.locks, id) === ym;
  const line = (a, b, c = '') => <><span className={c}>{a}</span><span className={`money ${c}`}>{b}</span></>;
  const decided = data.offpay?.find(x => x.id === `${ym}_${id}`), payOffs = days => batch([['offpay', `${ym}_${id}`, days === null ? null : { ym, staffId: id, days, by: user.uid, byName: user.name || '', at: new Date().toISOString() }, ...(days === null ? ['delete'] : [])]]);
  const saveRemark = () => batch([['remarks', `${ym}_${id}`, { text: remark.trim() }]]);

  function close() {
    if (sure !== 'close') return setSure('close');
    try {
      const c = closeMonth({ staffId: id, pos, user, now: new Date().toISOString(), today: today(), key: uid() + 'fin' });
      batch([...c.writes, ...c.settle.map(x => ['payments', x, { settled: ym }, 'merge'])]);
      toast(`${monthName(ym)} is paid and closed for ${s.name}`); setSure('');
    } catch (e) { toast(e.message); }
  }
  async function reopen() {
    if (sure !== 'open') return setSure('open');
    try {
      const prev = await store.get('slips', `${prevMonth(ym)}_${id}`), stop = [];
      const used = await new Promise((ok, no) => { stop.push(store.sub('payments', { settled: ym }, ok, no)); }); stop[0]?.();
      batch([['locks', `${ym}_${id}`, null, 'delete'], ['slips', `${ym}_${id}`, null, 'delete'], prev ? ['opening', id, { ym: prevMonth(ym), balance: prev.balance }] : ['opening', id, null, 'delete'],
        ...used.filter(x => x.staffId === id).map(x => ['payments', x.id, { settled: '', kind: 'advance' }, 'merge'])]);
      toast(`${monthName(ym)} is open again. The money already given is kept.`); setSure('');
    } catch (e) { failed(e); }
  }
  async function print() {
    if (can('closing')) saveRemark();
    const html = slipHTML({ staff: s, month: monthName(ym), m, pay, remark: remark.trim(), closed: !!slip, itemName: i => find('items', i)?.name || 'Item', rs, num, nice });
    if (window.claude?.use) { // the trial page cannot print, so it saves the slip as a file
      try { await saveFile(`salary-slip-${s.name.replace(/[^\p{L}\p{N}]+/gu, '-')}-${ym}.html`, `<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Salary slip</title><style>${SLIP_CSS}</style>${html}`); } catch (e) { toast('Not downloaded: ' + (e.message || e.code)); }
      return;
    }
    document.getElementById('printslip')?.remove();
    const box = document.createElement('div'); box.id = 'printslip'; box.innerHTML = `<style>${SLIP_CSS}</style>${html}`; document.body.append(box); window.print();
  }

  const byDay = Object.fromEntries(p.days.map(d => [d.date, d])), paidOn = new Set(m.payments.map(x => x.date)), lead = (dateOf(first).getDay() + 6) % 7;
  const d = byDay[day], changes = history.filter(h => h.staffId === id && h.date === day).sort((a, b) => a.at < b.at ? 1 : -1), said = x => [STATUS[x.status] || 'Not marked', (x.in || x.out) && `${clock(x.in) || '?'} to ${clock(x.out) || '?'}`, x.work?.length > 0 && x.work.map(w => `${find('items', w.item)?.name || 'Item'} ${num(+w.kg)} kg`).join(', '), x.spells?.length > 0 && x.status !== 'C' && `roasting ${x.spells.map(y => `${clock(y.from)} to ${clock(y.to)}`).join(' and ')}`].filter(Boolean).join(', ');
  return (
    <Modal onClose={onClose}><div className="stackup">
      <div className="row between nowrap"><div className="row nowrap"><Pic s={s} /><div><h2>{s.name}</h2><small>{monthName(ym)}, {pay}</small></div></div><button className="cancel" onClick={onClose}>Close</button></div>
      {slip ? <p className="closedbox"><Icon name="lock" />Paid and closed on {when(slip.at)} by {slip.byName}</p> : <MoneyBar earned={m.due} paid={m.taken + (m.extra || 0)} keepPct={rulesOn(cfg, today()).keepPct} />}
      <div className="sum">
        {line(`Wages${p.hours ? ` (${num(p.hours)} hours)` : ''}`, rs(p.wage))}
        {p.kg > 0 && line(`Contract (${num(p.kg)} kg)`, rs(p.contract))}
        {p.extra > 0 && line(`${num(p.extraDays)} off ${p.extraDays === 1 ? 'day' : 'days'} worked, allowed by owner`, rs(p.extra))}
        {p.deduction > 0 && line(`${num(p.unpaidLeave)} offs beyond the agreed ones`, rs(-p.deduction))}
        {m.opening !== 0 && line('Extra taken earlier', rs(m.opening))}
        {m.taken > 0 && line('Money already given', rs(-m.taken))}
        {slip ? line('Final payment', rs(slip.final), 'total') : line(m.left < 0 || m.extra > 0 ? 'Extra taken, cut from next month' : 'Left to pay', rs(m.extra > 0 ? m.extra - Math.min(0, m.left) : Math.abs(m.left)), 'total')}
      </div>
      {p.issues.length > 0 && <div className="warn">{p.issues.map((x, i) => <div key={i}>{x}</div>)}</div>}
      {can('closing') && !slip && p.askOffs > 0 && <div className="alertbox calm"><p><b>{num(p.askOffs)} {p.askOffs === 1 ? 'off was' : 'offs were'} not taken.</b> Pay {rs(p.askOffs * p.oneDay)} extra for {p.askOffs === 1 ? 'it' : 'them'}?</p><div className="row" style={{ marginTop: 8 }}><button className="excel grow" onClick={() => payOffs(p.askOffs)}>Pay {rs(p.askOffs * p.oneDay)}</button><button className="cancel grow" onClick={() => payOffs(0)}>Do not pay</button></div></div>}
      {can('closing') && !slip && decided && p.unused > 0 && <div className="row between"><small>Unused offs: {decided.days ? 'extra pay allowed' : 'no extra pay'}, by {decided.byName}</small><button onClick={() => payOffs(null)}>Change</button></div>}
      {!slip && <div className="row">{can('pay_add') && <button className="main grow" onClick={() => setGive(true)}>Give money</button>}{can('closing') && <button className="excel grow" disabled={!!why} onClick={close}>{sure === 'close' ? (m.left > 0 ? `Tap again: ${rs(m.left)} given` : 'Tap again to close') : 'Mark as paid'}</button>}</div>}
      {can('closing') && !slip && why && <small>Mark as paid: {why}</small>}
      <div className="row"><button className="grow" onClick={print}>{typeof window !== 'undefined' && window.claude ? 'Download salary slip' : 'Print salary slip'}</button>{can('closing') && canOpen && <button className="remove" onClick={reopen}>{sure === 'open' ? 'Tap again to open' : 'Open again'}</button>}</div>

      <div><h3>{daysText(p)}</h3><div className="cal">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <span key={i} className="wd">{x}</span>)}{Array.from({ length: lead }, (_, i) => <span key={'x' + i} />)}
        {monthDates(ym).map(x => <button key={x} className={`cell ${byDay[x]?.short || byDay[x]?.hold ? 'm-S' : byDay[x] ? `m-${byDay[x].status}` : ''}`} disabled={x > today()} aria-pressed={day === x} aria-label={`${nice(x)}, ${byDay[x] ? STATUS[byDay[x].status] : 'not marked'}`} onClick={() => setDay(day === x ? '' : x)}>{Number(x.slice(8))}{paidOn.has(x) && <i>₹</i>}</button>)}</div></div>
      {day && <div className="daybox"><div className="row between"><b>{nice(day)}</b>{d && <span className="money">{rs(d.wage + d.contract + (d.extra || 0))}</span>}</div>
        <p>{d ? said(d) : 'Not marked'}</p>
        {d?.hold && <small className="warn">{d.noSpell ? 'Roasting' : 'Out'} time is missing, so the pay is on hold</small>}
        {d?.short && <small className="warn">Too few hours, no pay for this day</small>}
        {d?.factoryHours !== undefined && <small>Factory: {num(d.factoryHours)} hours × ₹{num(d.hourRate)} = {rs(d.wage + d.extra)}{d.wage + d.extra < d.factoryHours * d.hourRate - .5 && ' (stops at one day’s pay)'}</small>}
        {d?.roastHours > 0 && <small>Roasting: {num(d.kg)} kg in {num(d.roastHours)} hours, {num(d.kg / d.roastHours)} kg per hour</small>}
        {d?.off && d.extra > 0 && <small>Weekly off, work allowed by an owner</small>}
        {d?.work.map((w, i) => <small key={i}>{find('items', w.item)?.name || 'Item'}: {num(w.kg)} kg × ₹{num(w.rate)}{d.share < 100 && ` × ${d.share}%`} = {rs(w.amt)}</small>)}
        {m.payments.filter(x => x.date === day).map(x => <small key={x.id}>Money given: {rs(x.amount)}{x.note && `, ${x.note}`}</small>)}
        {changes.map(h => <small key={h.id}>Changed by {h.byName || 'someone'}, {when(h.at)}{h.askedBy && `, asked by ${h.askedBy} (${h.reason})`}. Before: {said(h.before)}</small>)}
        {!slip && can('att_view') && <button onClick={() => { onClose(); go('day', { date: day }); }}>Open this day</button>}</div>}

      <div><h3>Money given</h3>{m.payments.map(x => <button key={x.id} className="payrow" disabled={!can('pay_edit') && !can('pay_del')} onClick={() => !slip && setEdit({ ...x, settled: '' })}><span className="grow"><b>{nice(x.date)}</b><small>{[x.kind === 'final' ? 'Final payment' : x.note, x.reason && `Reason: ${x.reason}`, x.byName && `by ${x.byName}`, x.used < x.amount && `part of ${rs(x.amount)}`].filter(Boolean).join(', ')}</small></span><span className="money">{rs(x.used)}</span></button>)}{!m.payments.length && <p className="soft">None for this month.</p>}</div>
      <label>Remarks for the slip<textarea rows={2} maxLength={400} readOnly={!can('closing')} value={remark} onChange={e => setRemark(e.target.value)} onBlur={can('closing') ? saveRemark : undefined} /></label>
      {give && <GiveMoney id={id} onClose={() => setGive(false)} />}
      {edit && <EditOpen id={edit.id} name={s.name} onClose={() => setEdit(null)} />}
    </div></Modal>
  );
}
// Loads the full payment, since the month shows only the part used.
function EditOpen({ id, name, onClose }) {
  const { store } = useApp(), [p, setP] = useState(null);
  useEffect(() => { store.get('payments', id).then(x => x ? setP({ ...x, id }) : onClose()).catch(onClose); }, [store, id]);
  return p && <EditPayment p={p} name={name} onClose={onClose} />;
}
