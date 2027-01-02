'use client';
import { useState } from 'react';
import { useApp, useRows } from './App';
import { Modal } from './ui';

// Which Google accounts can sign in.
export default function Access({ roles }) {
  const { user } = useApp(), rows = useRows('users', {}), [edit, setEdit] = useState(null), mine = (user.email || '').toLowerCase();
  return (
    <div className="card"><div className="row between"><h3>Who can sign in</h3><button onClick={() => setEdit({})}>Add account</button></div>
      <div>{!rows ? <p>Loading…</p> : [...rows].sort((a, b) => a.role.localeCompare(b.role) || (a.name || '').localeCompare(b.name || '')).map(u => {
        const inner = <><span className="grow"><b>{u.name || u.id}</b><small style={{ overflowWrap: 'anywhere' }}>{u.id}</small></span><span className={`tag ${u.role === 'owner' ? 'ok' : ''}`}>{u.id === mine ? 'You' : u.role === 'owner' ? 'Owner' : roles.find(r => r.id === u.roleId)?.name || 'No role'}</span></>;
        return u.id === mine ? <div key={u.id} className="payrow">{inner}</div> : <button key={u.id} className="payrow" onClick={() => setEdit(u)}>{inner}</button>;
      })}</div>
      {edit && <Form roles={roles} u={edit} rows={rows || []} onClose={() => setEdit(null)} />}</div>
  );
}

function Form({ u, roles, rows, onClose }) {
  const { batch, toast } = useApp(), [sure, setSure] = useState(false), [error, setError] = useState('');
  function submit(e) {
    e.preventDefault();
    const f = e.currentTarget.elements, email = u.id || f.email.value.trim().toLowerCase();
    if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email)) return setError('Check the email address.');
    if (!u.id && rows.some(x => x.id === email)) return setError('This account is already on the list.');
    batch([['users', email, { name: f.namedItem('name').value.trim(), ...(f.role.value === 'owner' ? { role: 'owner', roleId: '' } : { role: 'staff', roleId: f.role.value }) }, 'merge']]); toast('Saved'); onClose();
  }
  return (
    <Modal onClose={onClose}><form onSubmit={submit}><h2>{u.id ? 'Change account' : 'Add account'}</h2>
      <label>Google account email{u.id ? <b style={{ color: 'var(--ink)', overflowWrap: 'anywhere' }}>{u.id}</b> : <input type="email" name="email" required maxLength={100} autoComplete="off" autoCapitalize="none" />}</label>
      <label>Name shown in the app<input name="name" required maxLength={40} autoComplete="off" defaultValue={u.name} placeholder="Factory Manager" /></label>
      <label>Role<select name="role" defaultValue={u.role === 'owner' ? 'owner' : u.roleId || 'manager'}>{roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}<option value="owner">Owner, can do everything</option></select></label>
      <small>What a role can do is set in the chart below the accounts. Owners see everything, including salaries, Aadhaar and bank details.</small>
      {error && <p className="warn">{error}</p>}
      <div className="row"><button className="main grow">Save</button><button type="button" className="cancel" onClick={onClose}>Cancel</button>
        {u.id && <button type="button" className="remove" onClick={() => { if (!sure) return setSure(true); batch([['users', u.id, null, 'delete']]); toast('Removed. This account can no longer sign in.'); onClose(); }}>{sure ? 'Tap again to remove' : 'Remove'}</button>}</div>
    </form></Modal>
  );
}
