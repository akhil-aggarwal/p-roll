'use client';
import { useEffect, useState } from 'react';
import { EXTRA, ITEMS, label, risk, TICK, withPerm } from '@/lib/perms.mjs';
import { uid, when } from '@/lib/format';
import { useApp, useRows } from './App';
import { Modal } from './ui';
import Access from './Access';

// Owners make roles and tick what each one may do.
export default function Accounts() {
  const { batch, toast, user, ask, data } = useApp(), users = useRows('users', {}), log = useRows('permlog', {}), [id, setId] = useState(''), [edit, setEdit] = useState(null);
  const roles = [...(data.roles || [])].sort((a, b) => (b.id === 'manager') - (a.id === 'manager') || a.name.localeCompare(b.name)), role = roles.find(r => r.id === id) || roles[0];
  useEffect(() => { if (role && role.id !== id) setId(role.id); }, [role, id]);
  const used = r => (users || []).filter(u => u.role === 'staff' && u.roleId === r.id), note = text => ['permlog', uid(), { text, by: user.uid, byName: user.name || '', at: new Date().toISOString() }];

  function set(key, value) {
    const go = () => {
      const perms = withPerm(role.perms || {}, key, value), other = Object.keys(perms).filter(k => k !== key && !!perms[k] !== !!role.perms?.[k]);
      const text = `${role.name}: ${label(key)}, ${value ? 'allowed' : 'not allowed'}`, more = other.length ? ` Also ${value ? 'allowed' : 'turned off'}: ${other.map(label).join(', ')}` : '';
      batch([['roles', role.id, { perms }, 'merge'], note(text + (more && '.' + more))]); toast(text + (more && '.' + more));
    };
    if (value && risk(key)) ask({ title: `Allow "${label(key)}"?`, text: `${risk(key)} Role: ${role.name}.`, options: [['Allow', go, 'main'], ['Cancel', null, 'cancel']] }); else go();
  }
  const tick = (key, name) => <label><input type="checkbox" aria-label={`${role.name}: ${name}`} checked={!!role.perms?.[key]} onChange={e => set(key, e.target.checked)} /></label>;
  return <>
    <h2>Accounts and permissions</h2>
    <Access roles={roles} />
    <div className="card"><div className="row between"><h3>What each role can do</h3><button onClick={() => setEdit({})}>Add role</button></div>
      {!role ? <p>Loading…</p> : <>
        <div className="row chips">{roles.map(r => <button key={r.id} aria-pressed={r.id === role.id} onClick={() => setId(r.id)}>{r.name}</button>)}</div>
        <div className="row between"><small>{users && (used(role).length ? `Used by ${used(role).map(u => u.name || u.id).join(', ')}.` : 'No account has this role yet.')} A tick counts at once.</small><button onClick={() => setEdit(role)}>Rename or delete</button></div>
        <table className="perms"><thead><tr><th scope="col">{role.name}</th>{Object.values(TICK).map(t => <th scope="col" key={t}>{t}</th>)}</tr></thead>
          <tbody>{ITEMS.map(p => <tr key={p.key}><th scope="row">{p.name}{p.hot && <small className="warn">Sensitive</small>}{p.note && <small>{p.note}</small>}</th>
            {Object.keys(TICK).map(t => <td key={t}>{p.ticks.includes(t) ? tick(`${p.key}_${t}`, `${p.name}, ${TICK[t]}`) : <span className="soft" aria-hidden="true">–</span>}</td>)}</tr>)}</tbody></table>
        <table className="perms yes"><thead><tr><th scope="col">Also allowed to</th><th scope="col">Yes</th></tr></thead>
          <tbody>{EXTRA.map(p => <tr key={p.key}><th scope="row">{p.name}{p.note && <small>{p.note}</small>}</th><td>{tick(p.key, p.name)}</td></tr>)}</tbody></table></>}
      <small>Owners can always do everything. Only owners can open this page and download the backup.</small></div>
    {log?.length > 0 && <div className="card"><h3>Permission changes</h3>{[...log].sort((a, b) => a.at < b.at ? 1 : -1).slice(0, 15).map(x => <div className="payrow" key={x.id}><span className="grow">{x.text}<small>{x.byName}, {when(x.at)}</small></span></div>)}</div>}
    {edit && <RoleForm r={edit} roles={roles} used={edit.id ? used(edit) : []} note={note} onDone={setId} onClose={() => setEdit(null)} />}
  </>;
}

function RoleForm({ r, roles, used, note, onDone, onClose }) {
  const { batch, toast } = useApp(), [sure, setSure] = useState(false), [error, setError] = useState('');
  function submit(e) {
    e.preventDefault(); const f = e.currentTarget.elements, name = f.namedItem('name').value.trim(), id = r.id || uid();
    if (!name || roles.some(x => x.id !== r.id && x.name.toLowerCase() === name.toLowerCase())) return setError('Choose a name that is not used yet.');
    const from = roles.find(x => x.id === f.from?.value);
    batch([['roles', id, r.id ? { name } : { name, perms: from?.perms || {} }, 'merge'], note(r.id ? `${r.name} renamed to ${name}` : `New role: ${name}${from ? `, copied from ${from.name}` : ''}`)]); toast('Saved'); onDone(id); onClose();
  }
  function remove() {
    if (used.length) return setError(`Give ${used.map(u => u.name || u.id).join(', ')} another role first.`);
    if (!sure) return setSure(true);
    batch([['roles', r.id, null, 'delete'], note(`Role deleted: ${r.name}`)]); toast('Role deleted'); onClose();
  }
  return <Modal onClose={onClose}><form onSubmit={submit}><h2>{r.id ? 'Change role' : 'Add role'}</h2>
    <label>Role name<input name="name" required maxLength={30} autoComplete="off" defaultValue={r.name} placeholder="Accounts Head" /></label>
    {!r.id && <label>Start with<select name="from" defaultValue=""><option value="">Nothing ticked</option>{roles.map(x => <option key={x.id} value={x.id}>Same ticks as {x.name}</option>)}</select></label>}
    {error && <p className="warn">{error}</p>}
    <div className="row"><button className="main grow">Save</button><button type="button" className="cancel" onClick={onClose}>Cancel</button>{r.id && r.id !== 'manager' && <button type="button" className="remove" onClick={remove}>{sure ? 'Tap again to delete' : 'Delete'}</button>}</div></form></Modal>;
}
