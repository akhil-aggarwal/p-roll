'use client';
import { changeFrom } from '@/lib/pay.mjs';
import { RULES, rulesOn } from '@/lib/rules.mjs';
import { isTrial } from '@/lib/store';
import { today } from '@/lib/format';
import { useApp } from './App';
import { SyncInput } from './ui';

export default function Settings() {
  const { cfg, save, store, toast } = useApp(), now = rulesOn(cfg, today());
  const set = c => { const { id: _, ...old } = cfg; save('settings', 'main', { ...old, ...c }); toast('Saved'); };
  const names = key => v => { const list = [...new Set(v.split(',').map(x => x.trim()).filter(Boolean))]; if (!list.length) return toast('Keep at least one name here.'); if (list.join() !== cfg[key].join()) set({ [key]: list }); };
  function limits(e) {
    e.preventDefault(); const f = e.currentTarget.elements, mins = n => Math.round((+f[n].value || 0) * 60);
    set({ editDays: Math.round(+f.edit.value || 0), lockMins: Math.round(+f.lock.value || 0), rulesHist: changeFrom(cfg.rulesHist?.length ? cfg.rulesHist : [{ from: '2000-01-01', ...RULES }], { from: f.from.value, lateMins: mins('late'), earlyMins: mins('early'), minMins: mins('least'), keepPct: +f.keep.value, divisor: +f.divisor.value, remindAt: f.remind.value }) });
  }
  return <><h2>Settings</h2>
    <form className="card" id="limits" key={JSON.stringify(cfg.rulesHist || '') + cfg.editDays + '_' + cfg.lockMins} onSubmit={limits}><h3>Limits</h3><div className="two">
      <label>Late by this many hours is a half day<input type="number" name="late" min="0" max="12" step="0.25" required defaultValue={now.lateMins / 60} /></label>
      <label>Leaving early by this many hours is a half day (0 is off)<input type="number" name="early" min="0" max="12" step="0.25" required defaultValue={now.earlyMins / 60} /></label>
      <label>Working less than this many hours gets no pay (0 is off)<input type="number" name="least" min="0" max="12" step="0.25" required defaultValue={now.minMins / 60} /></label>
      <label>Part of earnings that must stay pending (%)<input type="number" name="keep" min="0" max="100" step="1" required defaultValue={now.keepPct} /></label>
      <label>One day of salary is<select name="divisor" defaultValue={now.divisor}><option value={30}>Salary ÷ 30</option><option value={26}>Salary ÷ 26</option><option value={0}>Salary ÷ days in that month</option></select></label>
      <label>Evening reminder from<input type="time" name="remind" required defaultValue={now.remindAt} /></label>
      <label>Managers&apos; saved entries lock after (minutes)<input type="number" name="lock" min="0" max="120" step="1" required defaultValue={cfg.lockMins} /></label>
      <label>Managers can mark missed days for the last (days)<input type="number" name="edit" min="0" max="31" step="1" required defaultValue={cfg.editDays} /></label>
      <label>Apply from<input type="date" name="from" required defaultValue={today()} /></label></div>
      <small>The change counts from the date you choose. Months already closed do not change. Hourly staff are always paid by the hour.</small><button className="main">Save limits</button></form>
    <div className="card">
      <label>Shifts running<select id="set-shifts" value={cfg.shifts} onChange={e => set({ shifts: +e.target.value })}>{[1, 2, 3].map(n => <option key={n}>{n}</option>)}</select></label>
      <label>Units, separated by commas<SyncInput id="set-units" value={cfg.units.join(', ')} wait={60000} onCommit={names('units')} /></label>
      <label>Groups, in the order of your sheet<SyncInput id="set-groups" value={cfg.groups.join(', ')} wait={60000} onCommit={names('groups')} /></label>
    </div>
    {isTrial && <button onClick={() => { store.reset(); toast('Sample data is back'); }}>Put the sample data back</button>}
  </>;
}
