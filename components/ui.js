'use client';
import { useEffect, useRef } from 'react';
import { photoOk } from '@/lib/person.mjs';
import { rs } from '@/lib/format';
import { useApp } from './App';

export function Modal({ onClose, children }) {
  const ref = useRef();
  useEffect(() => { const d = ref.current; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return <dialog ref={ref} onClose={e => { if (e.target === ref.current) onClose(); }}>{children}</dialog>;
}

const TINTS = ['#1456c4', '#0e7490', '#6d3fc0', '#1a7f45', '#b45309', '#a3265a'];
// The person's photo, or their first letter on their own colour.
export function Pic({ s }) {
  if (photoOk(s.photo)) return <img className="pic" src={s.photo} alt="" />;
  const n = [...s.id].reduce((t, c) => t + c.charCodeAt(0), 0);
  return <span className="pic" style={{ background: TINTS[n % TINTS.length] }} aria-hidden="true">{s.name.trim()[0]?.toUpperCase()}</span>;
}

export function UnitChips() {
  const { cfg, unit, setUnit } = useApp();
  return <div className="row chips">{['', ...cfg.units].map(u => <button key={u} aria-pressed={unit === u} onClick={() => setUnit(u)}>{u || 'All units'}</button>)}</div>;
}

const shareName = n => n === 50 ? 'Half rate' : n === 75 ? '3/4 rate' : n === 100 ? 'Full rate' : `${n}% of rate`;
export const shareOptions = v => [...new Set([50, 75, 100, ...(v == null ? [] : [Number(v)])])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{shareName(n)}</option>);

// How much of the earnings is already taken. Green is safe, orange is over the limit, red is more than earned.
export function MoneyBar({ earned, paid, keepPct, text = true }) {
  const limit = 100 - keepPct, pct = earned > 0 ? paid / earned * 100 : paid > 0 ? 101 : 0, kind = paid > earned ? 'red' : pct > limit + 1e-6 ? 'orange' : 'green';
  return (
    <span className={`mbar ${kind}`}>
      <span className="track"><span style={{ width: `${Math.min(100, pct)}%` }} /><i style={{ left: `${limit}%` }} /></span>
      {text && <span className="mtext"><span>{rs(paid)} of {rs(Math.max(0, earned))} taken</span><b>{earned >= paid ? `${rs(earned - paid)} left` : `${rs(paid - earned)} extra`}</b></span>}
    </span>
  );
}

// Never overwrites a box while someone is typing in it. `wait` groups fast typing into one save.
export function SyncInput({ value, onCommit, wait = 0, ...rest }) {
  const ref = useRef(), commit = useRef(onCommit), timer = useRef(), draft = useRef(null);
  useEffect(() => { commit.current = onCommit; });
  useEffect(() => { const e = ref.current; if (e !== document.activeElement && draft.current === null) e.value = value ?? ''; }, [value]);
  const flush = () => { clearTimeout(timer.current); if (draft.current !== null) { const v = draft.current; draft.current = null; commit.current(v); } };
  useEffect(() => flush, []);
  return <input ref={ref} defaultValue={value ?? ''} {...rest} onBlur={flush} onChange={e => { draft.current = e.target.value; clearTimeout(timer.current); if (wait) timer.current = setTimeout(flush, wait); else flush(); }} />;
}
