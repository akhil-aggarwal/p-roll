'use client';
import { useState } from 'react';
import { today } from '@/lib/format';
import { useShell } from './Shell';
import { Icon } from './icons';
import RegisterForm from './RegisterForm';

const LIST = [['salary', 'Salary', 'Monthly pay, slips and closing a month', 'salary'], ['staff', 'Staff', 'Register or edit people', 'staff'], ['roast', 'Roasting', 'Kg roasted by each person', 'roast'], ['rates', 'Roasting rates', 'Rate per kg for each item', 'rate'], ['settings', 'Settings', 'Limits, units, groups and shifts', 'gear']];
export default function More() {
  const { go } = useShell(), [sheet, setSheet] = useState(false);
  return <div className="list menu">
    {LIST.map(([k, t, d, icon]) => <button key={k} onClick={() => go(k)}><Icon name={icon} /><span><b>{t}</b><small>{d}</small></span></button>)}
    <button onClick={() => setSheet(true)}><Icon name="sheet" /><span><b>Attendance sheet</b><small>Download the register for Excel</small></span></button>
    {sheet && <RegisterForm date={today()} onClose={() => setSheet(false)} />}
  </div>;
}
