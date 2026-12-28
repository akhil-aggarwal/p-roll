'use client';
import { useState } from 'react';
import { useApp, useRows } from './App';
import { Modal } from './ui';

const ROLE = { owner: 'Owner, sees everything', staff: 'Manager, only what you tick below' };
// Which Google accounts can sign in.
export default function Access() {
  const { user } = useApp(), rows = useRows('users', {}), [edit, setEdit] = useState(null), mine = (user.email || '').toLowerCase();
  return (
    <div className="card"><div className="row between"><h3>Who can sign in</h3><button onClick={() => setEdit({})}>Add account</button></div>
      <div>{!rows ? <p>Loading…</p> : [...rows].sort((a, b) => a.role.localeCompare(b.role) || (a.name || '').localeCompare(b.name || '')).map(u => {
        const inner = <><span className="grow"><b>{u.name || u.id}</b><small style={{ overflowWrap: 'anywhere' }}>{u.id}</small></span><span className={`tag ${u.role === 'owner' ? 'ok' : ''}`}>{u.id === mine ? 'You' : u.role === 'owner' ? 'Owner' : 'Manager'}</span></>;
        return u.id === mine ? <div key={u.id} className="payrow">{inner}</div> : <button key={u.id} className="payrow" onClick={() => setEdit(u)}>{inner}</button>;
      })}</div>
      {edit && <Form u={edit} rows={rows || []} onClose={() => setEdit(null)} />}</div>
  );
}

function Form({ u, rows, onClose }) {
  const { batch, toast } = useApp(), [sure, setSure] = useState(false), [error, setError] = useState('');
  function submit(e) {
    e.preventDefault();
    const f = e.currentTarget.elements, email = u.id || f.email.value.trim().toLowerCase();
    if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email)) return setError('Check the email address.');
    if (!u.id && rows.some(x => x.id === email)) return setError('This account is already on the list.');
    batch([['users', email, { name: f.namedItem('name').value.trim(), role: f.role.value }, 'merge']]); toast('Saved'); onClose();
  }
  return (
    <Modal onClose={onClose}><form onSubmit={submit}><h2>{u.id ? 'Change account' : 'Add account'}</h2>
      <label>Google account email{u.id ? <b style={{ color: 'var(--ink)', overflowWrap: 'anywhere' }}>{u.id}</b> : <input type="email" name="email" required maxLength={100} autoComplete="off" autoCapitalize="none" />}</label>
      <label>Name shown in the app<input name="name" required maxLength={40} autoComplete="off" defaultValue={u.name} placeholder="Factory Manager" /></label>
      <label>Can use<select name="role" defaultValue={u.role || 'staff'}>{Object.entries(ROLE).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      <small>Owners also see salaries, balances, Aadhaar and bank details.</small>
      {error && <p className="warn">{error}</p>}
      <div className="row"><button className="main grow">Save</button><button type="button" className="cancel" onClick={onClose}>Cancel</button>
        {u.id && <button type="button" className="remove" onClick={() => { if (!sure) return setSure(true); batch([['users', u.id, null, 'delete']]); toast('Removed. This account can no longer sign in.'); onClose(); }}>{sure ? 'Tap again to remove' : 'Remove'}</button>}</div>
    </form></Modal>
  );
}
