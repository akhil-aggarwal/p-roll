'use client';
import { can, PERMS, withPerm } from '@/lib/perms.mjs';
import { useApp, useRows } from './App';
import Access from './Access';

// Owners tick what each manager account can do.
export default function Accounts() {
  const { batch, toast } = useApp(), rows = useRows('users', {}), people = (rows || []).filter(u => u.role === 'staff').sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id));
  const set = (u, p, value) => { batch([['users', u.id, { perms: withPerm(u, p.key, value) }, 'merge']]); toast(`${u.name || u.id}: ${p.name}, ${value ? 'allowed' : 'not allowed'}`); };
  return <>
    <h2>Accounts and permissions</h2>
    <Access />
    <div className="card"><div><h3>What managers can do</h3><small>Tick to allow. It counts at once. Owners can always do everything.</small></div>
      {!rows ? <p>Loading…</p> : !people.length ? <p>Add a manager account first.</p> :
        <div className="scroll"><table className="perms"><thead><tr><th scope="col">Permission</th>{people.map(u => <th scope="col" key={u.id}>{u.name || u.id}</th>)}</tr></thead>
          <tbody>{PERMS.map(p => <tr key={p.key}><th scope="row">{p.name}{p.note && <small className={p.note.startsWith('Sensitive') ? 'warn' : ''}>{p.note}</small>}</th>
            {people.map(u => <td key={u.id}><label><input type="checkbox" aria-label={`${u.name || u.id}: ${p.name}`} checked={can(u, p.key)} onChange={e => set(u, p, e.target.checked)} /></label></td>)}</tr>)}</tbody></table></div>}
      <small>Always owners only: approving requests, changing or deleting payments, closing a month, settings, and this page.</small></div>
  </>;
}
