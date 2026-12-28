'use client';
import { useState } from 'react';
import { addDays, employedOn, weeklyOff } from '@/lib/pay.mjs';
import { registerFile } from '@/lib/sheet.mjs';
import { fullDate, grouped, saveFile, today } from '@/lib/format';
import { useApp } from './App';
import { Modal } from './ui';

export default function RegisterForm({ date, onClose }) {
  const { store, data, cfg, unit } = useApp(), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const from = e.currentTarget.from.value, to = e.currentTarget.to.value, dates = [];
    if (from > to) return setError('The From date is after the To date.');
    for (let d = from; d <= to; d = addDays(d, 1)) { dates.push(d); if (dates.length > 93) return setError('Choose 3 months or less.'); }
    setError(''); setBusy(true);
    try {
      const of = {};
      (await store.range('attendance', from, to)).forEach(r => (of[r.staffId] ||= {})[r.date] = r);
      const people = data.staff.filter(s => (!unit || s.unit === unit) && (((!s.joined || s.joined <= to) && (!s.left || s.left >= from)) || Object.values(of[s.id] || {}).some(r => r.status)));
      if (!people.length) { setBusy(false); return setError('No staff in these dates.'); }
      await saveFile(`attendance-${from}-to-${to}.xlsx`, registerFile({
        title: `Attendance ${fullDate(from)} to ${fullDate(to)}${unit ? ', ' + unit : ''}`, dates,
        groups: grouped(people, cfg.groups).map(g => ({ name: g.name, people: g.people.map(s => ({ name: s.name, days: Object.fromEntries(dates.map(d => [d, of[s.id]?.[d]?.status || !(weeklyOff(s, d) && employedOn(s, d) && d <= today()) ? of[s.id]?.[d] : { status: 'O' }])) })) })),
      }));
      onClose();
    } catch (x) { console.error(x); setBusy(false); setError(x.code === 'unavailable' ? 'Connect to the internet to download the sheet.' : 'Not downloaded: ' + (x.message || x.code)); }
  }
  return (
    <Modal onClose={onClose}><form onSubmit={submit}><h2>Attendance sheet</h2>
      <p className="soft">Excel file with in and out times, ready to print on A4. {unit ? `${unit} only` : 'All units'}.</p>
      <div className="two"><label>From<input type="date" name="from" required max={today()} defaultValue={date.slice(0, 7) + '-01'} /></label><label>To<input type="date" name="to" required max={today()} defaultValue={date} /></label></div>
      {error && <p className="warn">{error}</p>}
      <div className="row"><button className="excel grow" disabled={busy}>{busy ? 'Preparing…' : 'Download Excel'}</button><button type="button" className="cancel" onClick={onClose}>Cancel</button></div>
    </form></Modal>
  );
}
