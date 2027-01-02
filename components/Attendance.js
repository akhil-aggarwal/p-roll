'use client';
import { useMemo, useRef, useState } from 'react';
import { addDays, employedOn, weeklyOff } from '@/lib/pay.mjs';
import { dayTodo } from '@/lib/alerts.mjs';
import { rulesOn } from '@/lib/rules.mjs';
import { nowTime } from '@/lib/time.mjs';
import { isTrial } from '@/lib/store';
import { grouped, today } from '@/lib/format';
import { useApp, useRows } from './App';
import { useShell } from './Shell';
import { UnitChips } from './ui';
import DateBar from './DateBar';
import DaySummary from './DaySummary';
import DayRow from './DayRow';
import RegisterForm from './RegisterForm';
import MustFinish from './MustFinish';

export default function Attendance() {
  const { data, cfg, unit, owner, can, user, batch, toast, isLocked, isAllowed, offLock, store } = useApp(), { date, only, setOnly, go, newDay } = useShell();
  const [shift, setShift] = useState(0), [sheet, setSheet] = useState(false), [phone] = useState(() => matchMedia('(pointer: coarse)').matches);
  const rows = useRows('attendance', [date, date]), records = useMemo(() => Object.fromEntries((rows || []).map(r => [r.staffId, r])), [rows]);
  const seen = Object.fromEntries(data.staff.map(s => [s.id, records[s.id]?.status || !weeklyOff(s, date) ? records[s.id] : { status: 'O' }]));
  const place = owner ? unit : '', list = data.staff.filter(s => employedOn(s, date) && (!place || s.unit === place) && (!shift || cfg.shifts < 2 || Number(s.shift) === shift));
  const todo = dayTodo({ staff: list, records: rows || [], date, locked: isLocked, allowed: isAllowed });
  // People stay on the list while it is filtered, so a row does not vanish as soon as it is marked.
  const held = useRef({}), key = `${only}|${date}|${place}|${shift}`;
  if (only && rows && held.current.key !== key) held.current = { key, ids: new Set(todo[only]?.map(s => s.id)) };
  const shown = only && held.current.key === key ? list.filter(s => held.current.ids.has(s.id)) : list;
  // On a phone today, a tap saves the time now. On a computer, or for an earlier day, times are typed.
  const typing = !phone || date !== today(), late = date < today() || nowTime() >= rulesOn(cfg, date).remindAt;
  const old = !can('fixes') && date < addDays(today(), -cfg.editDays);
  const cards = [['unmarked', 'not marked', todo.unmarked.length, true], ['noOut', late ? 'no out time' : 'still in', todo.noOut.length, late], ['noWork', 'roasting missing', todo.noWork.length, true]].filter(c => c[2]);

  // For a day the factory was closed.
  function restOff() {
    const who = { by: user.uid, byName: user.name || '', at: new Date().toISOString() }, ids = todo.unmarked.filter(s => !offLock(s, date)).map(s => s.id);
    const put = status => { const ops = ids.map(id => ['attendance', `${date}_${id}`, { date, staffId: id, status, auto: '', in: '', out: '', work: [], spells: [], ...who, ...(records[id]?.lockIn ? {} : { lockIn: store.stamp() }) }, 'merge']); for (let i = 0; i < ops.length; i += 4) batch(ops.slice(i, i + 4)); }; // small groups, since Firebase limits the checks per save
    put('O'); toast(`${ids.length} marked Off`);
  }

  return <>
    {!owner && can('att_edit') && <MustFinish />}
    <DateBar />
    {owner && <UnitChips />}
    {cfg.shifts > 1 && <div className="row chips">{[0, 1, 2, 3].slice(0, cfg.shifts + 1).map(i => <button key={i} aria-pressed={shift === i} onClick={() => setShift(i)}>{i ? `Shift ${i}` : 'All shifts'}</button>)}</div>}
    {old && <p className="alertbox calm">This day is older than {cfg.editDays} days. You can fill missing times. Anything else is sent to the owners as a request.</p>}
    {!rows ? <p>Loading…</p> : <>
      {owner && !only && <DaySummary date={date} list={list} records={seen} />}
      {list.length > 0 && (cards.length ? <div className="todo">{cards.map(([k, t, n, hot]) => <button key={k} className={hot ? 'hot' : 'calm'} aria-pressed={only === k} onClick={() => k === 'noWork' ? go('roast', { date }) : setOnly(only === k ? '' : k)}><b>{n}</b><span>{t}</span></button>)}</div> : <p className="left all">All done for this day</p>)}
      {only && <div className="row"><button className="grow" onClick={() => setOnly('')}>Show everyone</button>{only === 'unmarked' && !old && can('att_edit') && todo.unmarked.length > 1 && <button className="grow" onClick={restOff}>Mark all {todo.unmarked.length} as Off</button>}</div>}
      {can('sheet') && !only && <button className="excel" onClick={() => setSheet(true)}>Download attendance sheet</button>}
      {shown.length > 0 && <small>{!can('att_edit') ? 'You can only view attendance.' : typing ? 'Type 905 for 9:05. For absent type A, for off type O. Press Enter for the next box.' : 'Tap In when a person comes and Out when they leave. Tap ⋯ to change anything.'}{isTrial && !owner && ' Sample staff, saved in this browser only.'}</small>}
      {shown.length > 0 && <div className={`sheet ${typing ? 'typing' : ''}`}>
        {typing && <div className="drow top" aria-hidden="true"><span>Name</span><span>In</span><span>Out</span><span /><span /></div>}
        {grouped(shown, cfg.groups).map(g => [<h3 key={g.name}>{g.name}</h3>, ...g.people.map(s => <DayRow key={`${date}_${s.id}`} s={s} date={date} saved={records[s.id]} typing={typing} onDayChanged={newDay} />)])}
      </div>}
      {!list.length && <div className="card"><p>No staff here for this date.{can('staff_edit') && ' Add them under More, Staff.'}</p></div>}
    </>}
    {sheet && <RegisterForm date={date} onClose={() => setSheet(false)} />}
  </>;
}
