'use client';
import { useState } from 'react';
import { at, changeFrom } from '@/lib/pay.mjs';
import { check, photoOk } from '@/lib/person.mjs';
import { isTrial } from '@/lib/store';
import { byName, num, RATE_LABEL, today, TYPES, uid } from '@/lib/format';
import { useApp } from './App';
import { Modal, shareOptions } from './ui';
import PhotoField from './PhotoField';

const CHECKED = ['phone', 'familyPhone', 'aadhaar', 'pan', 'account', 'ifsc'];
const sorted = o => JSON.stringify(o, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(y => [y, x[y]])) : x);
// True when the form differs from what applies today, ignoring the date it started.
const differs = (history, entry) => { const cur = at(history, today()); if (!cur) return true; const { from: _, ...rest } = cur; return sorted(rest) !== sorted(entry); };

export default function StaffForm({ id, details, onClose }) {
  const { data, cfg, unit, find, saveAll, toast } = useApp();
  // Fixed when the form opens, so a change from another device does not alter it half-way.
  const [s] = useState(() => find('staff', id) || { unit: unit || cfg.units[0], group: cfg.groups[0], shift: 1, joined: today() });
  const [terms] = useState(() => find('pay', id)?.terms || []);
  const t = at(terms, today()) || { type: 'daily', share: 50, offs: 2 }, h = at(s.hoursHist, today()) || { start: '09:00', end: '18:00' };
  const [photo, setPhoto] = useState(photoOk(s.photo) ? s.photo : ''), [type, setType] = useState(t.type), [roasts, setRoasts] = useState(!!s.roasts), [problems, setProblems] = useState({});
  const doesRoast = roasts || type === 'contract';

  const checkOne = e => { const [v, p] = check(e.name, e.value); if (!p) e.value = v; setProblems(x => ({ ...x, [e.name]: p })); return !p; };
  const box = (name, label, rest = {}) => <label>{label}<input name={name} maxLength={40} autoComplete="off" defaultValue={details[name] ?? (name === 'phone' ? s.phone : '') ?? ''} aria-invalid={!!problems[name]} onBlur={e => checkOne(e.target)} {...rest} />{problems[name] && <span className="warn">{problems[name]}</span>}</label>;
  const choice = (name, label, list, value) => <label>{label}<select name={name} defaultValue={value}>{list.map(([k, x]) => <option key={k} value={k}>{x}</option>)}</select></label>;

  function submit(e) {
    e.preventDefault();
    const f = e.currentTarget.elements, v = n => f[n]?.value ?? '';
    const bad = CHECKED.filter(n => !checkOne(f[n]));
    if (bad.length) { f[bad[0]].focus(); return toast('Check the marked details.'); }
    const joined = v('joined'), from = id ? v('from') : joined, key = id || uid();
    if (v('left') && v('left') < joined) return toast('The last working day is before the joining date.');
    const itemRates = {};
    data.items.forEach(x => { const r = f['rate-' + x.id]; if (r ? r.value !== '' : t.itemRates?.[x.id] !== undefined) itemRates[x.id] = r ? +r.value : t.itemRates[x.id]; });
    const term = { type, rate: +v('rate') || 0, offs: type === 'monthly' ? +v('offs') || 0 : 0, share: +v('share') || t.share || 50, itemRates }, plan = { start: v('start'), end: v('end') };
    const jobs = [['private', key, Object.fromEntries([...CHECKED, 'address'].map(n => [n, v(n).trim()]))]];
    if (differs(terms, term)) jobs.push(['pay', key, { terms: changeFrom(terms, { from, ...term }) }]);
    jobs.push(['staff', key, { name: v('name').trim(), photo, unit: v('unit'), group: v('group'), sno: +v('sno') || '', mark: type === 'contract' ? 'C' : 'P', lateRule: type === 'daily' || type === 'monthly', shift: +v('shift') || s.shift || 1, joined, left: v('left'), roasts: doesRoast, hoursHist: differs(s.hoursHist, plan) ? changeFrom(s.hoursHist, { from, ...plan }) : s.hoursHist }]);
    saveAll(jobs); onClose();
  }

  return (
    <Modal onClose={onClose}><form onSubmit={submit}><h2>{id ? `Edit ${s.name}` : 'Register person'}</h2>
      <PhotoField photo={photo} setPhoto={setPhoto} />
      <label>Name<input name="name" required maxLength={60} autoComplete="off" defaultValue={s.name} /></label>
      <div className="two">{box('phone', 'Phone number', { type: 'tel' })}{box('familyPhone', 'Family phone number', { type: 'tel' })}</div>
      <label>Address<textarea name="address" rows={3} maxLength={300} defaultValue={details.address} /></label>
      <h3>ID and bank</h3><small>Only the owner login can see phone numbers, address, ID and bank details.{isTrial && <b className="warn"> This is the trial, so use made-up numbers.</b>}</small>
      <div className="two">{box('aadhaar', 'Aadhaar number', { inputMode: 'numeric' })}{box('pan', 'PAN number', { autoCapitalize: 'characters' })}{box('account', 'Bank account number', { inputMode: 'numeric' })}{box('ifsc', 'Bank IFSC code', { autoCapitalize: 'characters' })}</div>
      <h3>Work</h3><div className="two">
        {choice('unit', 'Unit', [...new Set([...cfg.units, s.unit])].map(u => [u, u]), s.unit)}
        {choice('group', 'Group on sheet', [...new Set([...cfg.groups, s.group || ''])].map(g => [g, g || 'No group']), s.group || '')}
        <label>S.No. on sheet<input type="number" name="sno" inputMode="numeric" min="1" step="1" defaultValue={s.sno} placeholder="Optional" /></label>
        {cfg.shifts > 1 && choice('shift', 'Shift', [1, 2, 3].slice(0, Math.max(cfg.shifts, s.shift || 1)).map(i => [i, `Shift ${i}`]), s.shift)}
        <label>Joined on<input type="date" name="joined" required defaultValue={s.joined} /></label>
        {id && <label>Last working day, if left<input type="date" name="left" defaultValue={s.left} /></label>}</div>
      <h3>Working hours decided</h3><div className="two"><label>Start<input type="time" name="start" required defaultValue={h.start} /></label><label>End<input type="time" name="end" required defaultValue={h.end} /></label></div>
      <h3>Pay decided</h3><div className="two">
        <label>Paid by<select name="type" value={type} onChange={e => setType(e.target.value)}>{Object.entries(TYPES).map(([k, x]) => <option key={k} value={k}>{x}</option>)}</select></label>
        <label>{RATE_LABEL[type]}<input type="number" name="rate" inputMode="decimal" min="0" step="any" required={type !== 'contract'} placeholder={type === 'contract' ? 'Blank if none' : ''} defaultValue={t.rate} /></label>
        {type === 'monthly' && <label>Paid offs per month<input type="number" name="offs" inputMode="decimal" min="0" max="31" step="0.5" defaultValue={t.offs ?? 0} /></label>}</div>
      <label className="check"><input type="checkbox" name="roasts" checked={doesRoast} disabled={type === 'contract'} onChange={e => setRoasts(e.target.checked)} />Also does contract roasting</label>
      {doesRoast && <div className="stackup"><label>Contract rate when also paid a wage that day<select name="share" defaultValue={t.share ?? 50}>{shareOptions(t.share)}</select></label>
        <details><summary>Different item rates for this person</summary><p className="soft" style={{ marginBlock: 8 }}>Leave blank to use the normal rate.</p>
          <div className="two">{data.items.filter(x => x.active !== false || t.itemRates?.[x.id]).sort(byName).map(x => <label key={x.id}>{x.name}<input type="number" name={'rate-' + x.id} inputMode="decimal" min="0" step="any" defaultValue={t.itemRates?.[x.id]} placeholder={`₹${num(+at(find('itemRates', x.id)?.rates, today())?.rate || 0)} per kg`} /></label>)}{!data.items.length && <p>Add items in the Rates tab first.</p>}</div></details></div>}
      {id && <><label>Changes to hours or pay apply from<input type="date" name="from" required defaultValue={today()} /></label><small>Earlier days keep the old hours and pay. To correct a mistake, choose the joining date.</small></>}
      <div className="row"><button className="main grow">Save</button><button type="button" className="cancel" onClick={onClose}>Cancel</button></div>
    </form></Modal>
  );
}
