'use client';
import { useState } from 'react';
import { at, changeFrom } from '@/lib/pay.mjs';
import { byName, num, today, uid } from '@/lib/format';
import { useApp } from './App';
import { Modal } from './ui';

export default function Rates() {
  const { data, find } = useApp(), [open, setOpen] = useState(null);
  return <>
    <div className="row between"><h2>Roasting rates</h2><button className="main" onClick={() => setOpen('')}>Add item</button></div>
    <p className="soft">Full contract rate per kg. A person&apos;s own rates are set in the Staff tab.</p>
    <div className="list">
      {[...data.items].sort((a, b) => (a.active === false) - (b.active === false) || byName(a, b)).map(x => <button key={x.id} className="person card" onClick={() => setOpen(x.id)}><b>{x.name}</b><span className="money">₹{num(+at(find('itemRates', x.id)?.rates, today())?.rate || 0)} per kg</span>{x.active === false && <small>Not in use</small>}</button>)}
      {!data.items.length && <div className="card"><p>No items yet. Add each grain with its rate.</p></div>}
    </div>
    {open !== null && <ItemForm id={open} onClose={() => setOpen(null)} />}
  </>;
}

function ItemForm({ id, onClose }) {
  const { find, saveAll } = useApp(), x = find('items', id), rates = find('itemRates', id)?.rates || [], now = at(rates, today())?.rate;
  function submit(e) {
    e.preventDefault();
    const f = e.currentTarget.elements, key = id || uid(), rate = +f.rate.value;
    const jobs = [['items', key, { name: f.name.value.trim(), active: f.active ? f.active.checked : true }]];
    if (now === undefined || +now !== rate) jobs.push(['itemRates', key, { rates: changeFrom(rates, { from: f.from.value, rate }) }]);
    saveAll(jobs); onClose();
  }
  return (
    <Modal onClose={onClose}><form onSubmit={submit}><h2>{id ? 'Edit item' : 'Add item'}</h2>
      <label>Item<input name="name" required maxLength={60} defaultValue={x?.name} /></label>
      <div className="two"><label>Rate per kg (₹)<input type="number" name="rate" inputMode="decimal" min="0" step="any" required defaultValue={now} /></label><label>Rate applies from<input type="date" name="from" required defaultValue={id ? today() : today().slice(0, 7) + '-01'} /></label></div>
      {id && <label className="check"><input type="checkbox" name="active" defaultChecked={x?.active !== false} />In use</label>}
      <div className="row"><button className="main grow">Save</button><button type="button" className="cancel" onClick={onClose}>Cancel</button></div>
    </form></Modal>
  );
}
