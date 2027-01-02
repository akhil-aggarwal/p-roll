// Saved entries lock after a few minutes. After that, managers ask an owner to change them.
import { hours, isWorking } from './pay.mjs';

export const ms = t => !t ? 0 : typeof t === 'number' ? t : t.toMillis ? t.toMillis() : t.seconds ? t.seconds * 1000 : 0;
// True when everything in `a` is still there in `b`. Adding more is not a change.
export const keeps = (a = [], b = []) => a.every(x => b.some(y => JSON.stringify(x) === JSON.stringify(y)));

// The database notes when each part was first saved: lockIn, lockOut and lockWork.
export const PARTS = { lockIn: r => !!(r?.status || r?.in), lockOut: r => !!r?.out, lockWork: r => r?.work?.length > 0 };

/* True when a manager must ask an owner for this change. Filling in what is missing is always allowed.
   The same test runs in firestore.rules, so it cannot be skipped. */
export function needsOwner(r, next, { now, lockMins, fullDay = false }) {
  const fresh = k => ms(r[k]) > 0 && now < ms(r[k]) + lockMins * 60000 - 5000, work = r.work || [];
  const outNew = !r.out && !!next.out, workNew = !work.length && next.work.length > 0;
  // Entering the out time or the roasting can change the kind of day, such as to Half day or Contract.
  const kindFree = isWorking(r.status) && isWorking(next.status) && (outNew || workNew || fullDay || fresh('lockOut') || fresh('lockWork'));
  return ((!!r.status && r.status !== next.status && !kindFree) || (!!r.in && r.in !== next.in)) && !fresh('lockIn')
    || !!r.out && r.out !== next.out && !fresh('lockOut')
    || (!keeps(work, next.work) || !keeps(r.spells, next.spells)) && !fresh('lockWork');
}

const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const flip = t => `${String((+t.slice(0, 2) + 12) % 24).padStart(2, '0')}${t.slice(2)}`;
/* Finds a time that looks like an AM and PM mix-up. Returns null, or { k, time, fix } where fix is
   the same time 12 hours away, if that one looks right. */
export function oddTime(plan, r, keys = ['in', 'out']) {
  const byDay = plan.end > plan.start;
  const badIn = t => byDay && (t >= plan.end || mins(t) < mins(plan.start) - 300);
  const badOut = t => { const h = hours(r.in, t); return !(h > 0 && h <= 14) || (byDay && t < r.in); };
  for (const [k, bad] of [['in', badIn], ['out', badOut]]) {
    if (!keys.includes(k) || !r[k] || (k === 'out' && !r.in) || !bad(r[k])) continue;
    const other = flip(r[k]); return { k, time: r[k], fix: bad(other) ? '' : other };
  }
  return null;
}
