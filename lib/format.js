import { ymd } from './pay.mjs';

export const num = n => (Math.round(n * 100) / 100).toLocaleString('en-IN');
export const rs = n => (n < 0 ? '−' : '') + '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN');
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const clock = t => { if (!t) return ''; const [h, m] = t.split(':'); return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`; };
export const dateOf = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const nice = s => dateOf(s).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
export const fullDate = s => dateOf(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const today = () => ymd(new Date());
export const monthName = ym => dateOf(ym + '-01').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
export const when = iso => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const byName = (a, b) => a.name.localeCompare(b.name);

// The S.No. on the paper sheet comes first; people without one follow by name.
export const bySheet = (a, b) => (a.sno || 1e9) - (b.sno || 1e9) || byName(a, b);

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const STATUS = { P: 'Present', H: 'Half day', C: 'Contract', A: 'Absent', O: 'Off' };
export const TYPES = { hourly: 'Hourly', daily: 'Daily wage', monthly: 'Monthly salary', contract: 'Contract (per kg)' };
export const RATE_LABEL = { hourly: 'Rate per hour (₹)', daily: 'Wage per day (₹)', monthly: 'Salary per month (₹)', contract: 'Daily wage on wage days (₹)' };
export const DEFAULTS = { editDays: 2, lockMins: 5, shifts: 1, units: ['Balkala', 'Greenland'], groups: ['Admin', 'Bansal Group', 'BG Group', 'Contract'] };

// Groups in the order set in Settings, then any others.
export function grouped(list, groups) {
  const names = [...groups, ...new Set(list.map(s => s.group || '').filter(x => !groups.includes(x)))];
  return names.map(name => ({ name: name || 'No group', people: list.filter(s => (s.group || '') === name).sort(bySheet) })).filter(g => g.people.length);
}

// The trial page on claude.ai saves files through its own confirmation.
export async function saveFile(filename, data) {
  if (window.claude?.use) {
    const d = await window.claude.use('downloads');
    if (!d) throw new Error('downloads are not available in this view.');
    return d.save({ filename, data });
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type: 'application/octet-stream' }) : data); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
