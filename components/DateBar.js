'use client';
import { addDays } from '@/lib/pay.mjs';
import { today } from '@/lib/format';
import { useShell } from './Shell';

export default function DateBar() {
  const { date, setDate, setOnly } = useShell(), go = d => { setOnly(''); setDate(d); };
  return (
    <div className="row nowrap">
      <button aria-label="Previous day" onClick={() => go(addDays(date, -1))}>‹</button>
      <input className="grow" type="date" id="date" aria-label="Date" value={date} max={today()} onChange={e => go(e.target.value)} />
      <button aria-label="Next day" disabled={date >= today()} onClick={() => go(addDays(date, 1))}>›</button>
    </div>
  );
}
