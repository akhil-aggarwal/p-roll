// Reads a time the way it is written on paper: 905, 9:05, 9.05, 5:30, 17:30, 5:30p.
const pad = n => String(n).padStart(2, '0');
const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const apart = (a, b) => { const d = Math.abs(a - b); return Math.min(d, 1440 - d); };

// Without AM or PM, picks whichever is closer to `near`, the person's own decided time. Returns null if it is not a time.
export function readTime(text, near) {
  const t = String(text).toLowerCase().replace(/\s/g, '').replace('.', ':');
  const x = /^(\d{1,2}):(\d{2})(am?|pm?)?$/.exec(t) || /^(\d{1,2}?)(\d{2})?(am?|pm?)?$/.exec(t);
  if (!x) return null;
  const h = +x[1], m = +(x[2] || 0), half = x[3]?.[0];
  if (h > 23 || m > 59 || (half && (h < 1 || h > 12))) return null;
  if (half) return `${pad(h % 12 + (half === 'p' ? 12 : 0))}:${pad(m)}`;
  if (h === 0 || h > 12) return `${pad(h)}:${pad(m)}`;
  return [h % 12, h % 12 + 12].map(k => `${pad(k)}:${pad(m)}`).sort((a, b) => apart(mins(a), mins(near)) - apart(mins(b), mins(near)))[0];
}
export const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
