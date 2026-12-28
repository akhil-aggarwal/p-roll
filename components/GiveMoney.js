'use client';
import { useState } from 'react';
import { addDays, employedOn } from '@/lib/pay.mjs';
import { give, level } from '@/lib/ledger.mjs';
import { rulesOn } from '@/lib/rules.mjs';
import { byName, rs, today, uid } from '@/lib/format';
import { useApp } from './App';
import { useShell } from './Shell';
import { Modal, MoneyBar, Pic } from './ui';

export default function GiveMoney({ id: first = '', onClose }) {
  const { store, user, owner, data, cfg, batch, find, toast } = useApp(), { money } = useShell();
  const [id, setId] = useState(first), [search, setSearch] = useState(''), [amount, setAmount] = useState(''), [ask, setAsk] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [key] = useState(() => uid() + 'pay');
  const s = find('staff', id), pos = money && id ? money[id] : null, t = today(), keepPct = rulesOn(cfg, t).keepPct, n = Number(amount);

  if (!s) {
    const list = data.staff.filter(x => employedOn(x, t) && x.name.toLowerCase().includes(search.trim().toLowerCase())).sort(byName);
    return <Modal onClose={onClose}><div className="stackup"><div className="row between nowrap"><h2>Give money to</h2><button className="cancel" onClick={onClose}>Close</button></div>
      {data.staff.length > 8 && <input type="search" placeholder="Search name" aria-label="Search name" value={search} onChange={e => setSearch(e.target.value)} />}
      <div className="faces">{list.map(x => <button key={x.id} onClick={() => setId(x.id)}><Pic s={x} /><span>{x.name}</span></button>)}{!list.length && <p>No one found.</p>}</div></div></Modal>;
  }

  async function submit(e) {
    e.preventDefault();
    const f = e.currentTarget.elements, body = { staffId: id, amount: n, date: f.date.value, note: f.note.value, reason: f.reason?.value || '', key, sure: !!ask };
    setBusy(true); setError('');
    try {
      let answer;
      if (owner) { const { writes, ...a } = give({ body, staff: s, pos, cfg, user, now: new Date().toISOString(), today: t }); answer = a; if (writes.length) batch(writes); }
      else answer = await store.give(body);
      if (answer.status === 'saved') { toast(`${rs(n)} given to ${s.name}`); return onClose(); }
      if (answer.status === 'requested') { toast('Sent to the owners. Give the money only after it is approved.'); return onClose(); }
      if (answer.status === 'bad') setError(answer.message); else setAsk(answer.status);
    } catch (x) { console.error(x); setError(x.message); }
    setBusy(false);
  }
  const kind = pos && n > 0 ? level(pos, n, keepPct) : 'ok';
  return (
    <Modal onClose={onClose}><form onSubmit={submit}>
      <div className="row between nowrap"><div className="row nowrap"><Pic s={s} /><h2>{s.name}</h2></div>{!first && <button type="button" className="cancel" onClick={() => { setId(''); setAsk(''); }}>Change</button>}</div>
      {pos && <MoneyBar earned={pos.earned} paid={pos.paid + (n > 0 ? n : 0)} keepPct={keepPct} />}
      <div className="quick">{[500, 1000, 2000].map(x => <button type="button" key={x} aria-pressed={n === x} onClick={() => { setAmount(String(x)); setAsk(''); }}>{rs(x)}</button>)}</div>
      <label>Amount (₹)<input type="number" name="amount" inputMode="numeric" min="1" step="1" required value={amount} onChange={e => { setAmount(e.target.value); setAsk(''); }} /></label>
      <div className="two"><label>Date<input type="date" name="date" required max={t} min={addDays(t, -31)} defaultValue={t} /></label><label>Remark<input name="note" maxLength={120} placeholder="Optional" /></label></div>
      {owner && ask && <p className="alertbox">{kind === 'beyond' ? `This is ${rs(pos.paid + n - pos.earned)} more than ${s.name} has earned so far. The extra will be cut from the next month.` : `Advance exceeds the threshold limit. Less than ${keepPct}% of the earnings will stay pending.`} Tap again to give it anyway.</p>}
      {!owner && ask && <><p className="alertbox">{ask === 'reason' ? 'Advance exceeds the threshold limit. Write the reason to give it. The owners will see this.' : 'This is more than the person has earned so far. Only an owner can approve it. Write the reason to send a request.'}</p>
        <label>Reason<textarea name="reason" rows={2} maxLength={300} required autoFocus /></label></>}
      {error && <p className="warn">{error}</p>}
      <div className="row"><button className="main grow" disabled={busy}>{busy ? 'Saving…' : ask === 'approval' && !owner ? 'Send request' : ask ? 'Give anyway' : 'Give money'}</button><button type="button" className="cancel" onClick={onClose}>Cancel</button></div>
    </form></Modal>
  );
}
