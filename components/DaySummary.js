import { nice } from '@/lib/format';

// The day at a glance: a ring for the share, and the count of each kind.
export default function DaySummary({ date, list, records }) {
  const n = { P: 0, H: 0, C: 0, A: 0, O: 0, '': 0 };
  list.forEach(s => n[records[s.id]?.status || '']++);
  const came = n.P + n.H + n.C, all = list.length;
  const parts = [['came', 'Came', came], ['absent', 'Absent', n.A], ['off', 'Off', n.O], ['open', 'Not marked', n['']]];
  const arcs = parts.map(([k, , v], i) => ({ k, v, len: v / all * 100, from: parts.slice(0, i).reduce((t, p) => t + p[2], 0) / all * 100, gap: v === all ? 0 : 1.5 })).filter(a => a.v);
  return (
    <section className="card day-sum" id="summary"><h2>{nice(date)}</h2>
      <div className="ring">
        <svg viewBox="0 0 100 100" aria-hidden="true"><circle className="track" cx="50" cy="50" r="41" />
          <g transform="rotate(-90 50 50)">{arcs.map(a => <circle key={a.k} className={a.k} cx="50" cy="50" r="41" pathLength="100" strokeDasharray={`${a.len - a.gap} ${100 - a.len + a.gap}`} strokeDashoffset={-a.from} />)}</g></svg>
        <p><b>{came}</b><span>of {all} came</span></p>
      </div>
      <div className="tiles">{parts.map(([k, t, v]) => <p key={k} className={`${k} ${v ? '' : 'zero'}`}><b>{v}</b><span>{t}</span></p>)}</div>
      {n.H > 0 && <small>{n.H} of those who came {n.H === 1 ? 'is' : 'are'} on half day.</small>}
    </section>
  );
}
