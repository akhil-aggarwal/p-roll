'use client';
import { useState } from 'react';
import { at, offDayOn } from '@/lib/pay.mjs';
import { byName, clock, num, today, WEEKDAYS } from '@/lib/format';
import { useApp } from './App';
import { Pic, UnitChips } from './ui';
import StaffForm from './StaffForm';

const PER = { hourly: '/hour', daily: '/day', monthly: '/month', contract: '/day + kg' };
export default function Staff() {
  const { data, unit, find, store, can, toast } = useApp(), [showLeft, setShowLeft] = useState(false), [form, setForm] = useState(null);
  const gone = s => s.left && s.left < today(), list = data.staff.filter(s => (!unit || s.unit === unit) && (showLeft || !gone(s))).sort(byName);
  // Private details are read only when the form opens. If that fails the form stays shut, so blanks can never be saved over them.
  async function edit(id) {
    try {
      const [ids, esi, contact] = await Promise.all([can('ids_view') ? store.get('private', id) : null, can('esi_view') ? store.get('esi', id) : null, store.get('contacts', id)]);
      setForm({ id, details: { ...ids, esi: esi?.no || '', ...Object.fromEntries(Object.entries(contact || {}).filter(([, v]) => v)) } });
    }
    catch (e) { console.error(e); toast('Could not open this person. Check the internet and try again.'); }
  }
  return <>
    <div className="row between"><h2>{list.length} staff</h2>{can('staff_edit') && <button className="main" onClick={() => setForm({ id: '', details: {} })}>Register person</button>}</div>
    <UnitChips />
    <div className="list">{list.map(s => {
      const t = at(find('pay', s.id)?.terms, today()), h = at(s.hoursHist, today());
      return <button key={s.id} className="person card haspic" onClick={() => edit(s.id)}><Pic s={s} /><b>{s.name}</b>
        <span className="money">{!t ? can('sal_view') && <span className="tag hot">Salary not set</span> : (t.type === 'contract' && !+t.rate ? 'Per kg' : `₹${num(+t.rate || 0)}${PER[t.type]}`)}</span>
        <small>{s.unit}{h && `, ${clock(h.start)} to ${clock(h.end)}`}{t?.type === 'monthly' && `, ${t.offs || 0} offs`}{offDayOn(s, today()) >= 0 && `, ${WEEKDAYS[offDayOn(s, today())]} off`}{gone(s) && ', left'}</small></button>;
    })}</div>
    {data.staff.some(gone) && <button onClick={() => setShowLeft(!showLeft)}>{showLeft ? 'Hide' : 'Show'} people who left</button>}
    {form && <StaffForm {...form} onClose={() => setForm(null)} />}
  </>;
}
