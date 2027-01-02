'use client';
import { useState } from 'react';
import { today } from '@/lib/format';
import { useApp } from './App';
import { useShell } from './Shell';
import { Icon } from './icons';
import RegisterForm from './RegisterForm';
import Backup from './Backup';

// Screen, name, what it is for, icon, and the permission it needs ('owner' for owners only).
const LIST = [['salary', 'Salary', 'Monthly pay, slips and balances', 'salary', 'sal_view'], ['staff', 'Staff', 'Register or edit people', 'staff', 'staff_view'], ['roast', 'Roasting', 'Kg roasted by each person', 'roast', 'owner'], ['rates', 'Roasting rates', 'Rate per kg for each item', 'rate', 'rates_view'], ['settings', 'Settings', 'Limits, units, groups and shifts', 'gear', 'settings'], ['accounts', 'Accounts and permissions', 'Who can sign in and what each one can do', 'lock', 'owner'], ['record', "Managers' record", 'Missed times, late entries and changes', 'bell', 'record']];
export default function More() {
  const { go } = useShell(), { owner, can } = useApp(), [sheet, setSheet] = useState(false);
  return <div className="list menu">
    {LIST.filter(x => x[4] === 'owner' ? owner : can(x[4])).map(([k, t, d, icon]) => <button key={k} onClick={() => go(k)}><Icon name={icon} /><span><b>{t}</b><small>{d}</small></span></button>)}
    {can('sheet') && <button onClick={() => setSheet(true)}><Icon name="sheet" /><span><b>Attendance sheet</b><small>Download the register for Excel</small></span></button>}
    {owner && <Backup />}
    {sheet && <RegisterForm date={today()} onClose={() => setSheet(false)} />}
  </div>;
}
