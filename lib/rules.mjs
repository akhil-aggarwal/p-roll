// Limits that owners can change in Settings, each change applying from a chosen date.
import { at, isMixed, tooShort } from './pay.mjs';
import { keeps } from './locks.mjs';

export const RULES = { lateMins: 120, earlyMins: 0, minMins: 120, keepPct: 20, divisor: 30, remindAt: '20:00' };
export const rulesOn = (cfg, date) => { const { from: _, ...r } = at(cfg?.rulesHist, date) || {}; return { ...RULES, ...r }; };

const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
// Minutes from b to a, always the shorter way round, so night shifts work.
const gap = (a, b) => (((mins(a) - mins(b) + 720) % 1440) + 1440) % 1440 - 720;

export const cameStatus = s => s.mark || (s.group === 'Contract' ? 'C' : 'P');

/* What kind of day it is once a time is entered. A person who comes too late gets a half day by itself.
   `auto` remembers why: 'late', 'early', 'ok' when an owner allowed a full day anyway,
   or 'paid' when an owner allowed pay for a very short day. */
// Daily wage and salaried people get no pay for a day shorter than the limit. Hourly people are paid by the hour.
export const isShort = (s, r, rule) => (s.lateRule !== false || s.mark === 'C') && tooShort(r, rule.minMins);

export function judge(s, r, rule, plan) {
  let status = r.status, auto = r.auto || '';
  if (!['P', 'H', 'C'].includes(status)) { status = cameStatus(s); auto = ''; }
  // Factory work with roasting is paid by the hour, so there is no half day.
  if (isMixed({ ...r, status }) && r.spells?.length) return { status: 'P', auto: '' };
  if (status === 'C' || s.lateRule === false || auto === 'ok' || auto === 'paid' || (status === 'H' && !auto)) return { status, auto };
  if (r.in && rule.lateMins > 0 && gap(r.in, plan.start) >= rule.lateMins) auto = 'late';
  else if (r.out && rule.earlyMins > 0 && gap(plan.end, r.out) >= rule.earlyMins) auto = 'early';
  else auto = '';
  return { status: auto ? 'H' : 'P', auto };
}

// True when something already written is being changed, so the old value must be kept in the record. Adding one more roasted item is not a change.
export const altered = (a, b) => !!a && ((a.status && a.status !== b.status) || (a.in && a.in !== b.in) || (a.out && a.out !== b.out) || !keeps(a.work, b.work) || !keeps(a.spells, b.spells));

/* Puts an approved request onto the entry as it is now. Only what was asked for changes, so an Out marked
   in between stays. Returns null when the same part was changed by someone else meanwhile. */
export function applyFix(s, now, before, after, rule, plan) {
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), keys = ['in', 'out', 'work', 'spells', 'none', 'status'].filter(k => !eq(before[k], after[k])), works = x => ['P', 'H', 'C'].includes(x);
  if (!works(after.status)) return eq(now.status, before.status) || (works(now.status) && works(before.status)) ? { ...after, work: after.work, spells: after.spells } : null;
  const x = { ...now };
  for (const k of keys) {
    if (!eq(now[k], before[k]) && !eq(now[k], after[k]) && !(k === 'status' && works(now.status) && works(before.status))) return null;
    x[k] = after[k];
  }
  return { ...x, ...judge(s, x, rule, plan) };
}
