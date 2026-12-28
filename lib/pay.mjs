// All pay rules live in this one file. No screen or database code here.

export const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const daysInMonth = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
export const monthDates = ym => Array.from({ length: daysInMonth(ym) }, (_, i) => `${ym}-${pad(i + 1)}`);
export const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };

// A history is a list of {from: 'YYYY-MM-DD', ...}. The latest entry on or before the date applies.
export function at(history, date) {
  const h = [...(history || [])].sort((a, b) => a.from < b.from ? -1 : 1);
  let r = h[0] || null;
  for (const e of h) if (e.from <= date) r = e;
  return r;
}
// A change applies from its date onward, so it replaces anything saved for later dates.
export const changeFrom = (history, entry) => [...(history || []).filter(e => e.from < entry.from), entry];

const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
// An out time earlier than the in time means the shift ended the next day.
export function hours(a, b) {
  if (!a || !b) return 0;
  let d = mins(b) - mins(a);
  if (d < 0) d += 1440;
  return d / 60;
}

// The weekly off that applied on a date: 0 is Sunday, -1 is none. A change never touches earlier days.
export const offDayOn = (s, date) => Number([...(s?.offHist || [])].filter(e => e.from <= date).sort((a, b) => a.from < b.from ? -1 : 1).at(-1)?.day ?? -1);
export const weeklyOff = (s, date) => { const [y, m, d] = date.split('-').map(Number); return offDayOn(s, date) === new Date(y, m - 1, d).getDay(); };

// Factory work and roasting on the same day. `spells` are the roasting times: [{ from, to }].
export const isMixed = r => (r.status === 'P' || r.status === 'H') && r.work?.length > 0;
export const roastHours = spells => (spells || []).reduce((n, x) => n + hours(x.from, x.to), 0);
// Says what is wrong with the roasting times, or ''. Counted from the In time, so night shifts work.
export function spellProblem(r) {
  if (!r.spells?.length) return 'enter the roasting From and To time';
  const base = r.in || r.spells[0].from, pos = t => (mins(t) - mins(base) + 1440) % 1440;
  const list = r.spells.map(x => [pos(x.from), pos(x.to)]).sort((a, b) => a[0] - b[0]);
  if (list.some(([a, b], i) => b <= a || (r.out && b > pos(r.out)) || (i && a < list[i - 1][1]))) return r.spells.length > 1 ? 'roasting times must be between In and Out, and not overlap' : 'roasting time must be between In and Out';
  return '';
}

// True when a wage or salary day is too short to be paid. Needs both times. An owner can allow it ('paid').
export const tooShort = (r, minMins) => minMins > 0 && (r.status === 'P' || r.status === 'H') && !!r.in && !!r.out && r.auto !== 'paid' && !isMixed(r) && hours(r.in, r.out) * 60 < minMins;

export const isWorking = s => s === 'P' || s === 'H' || s === 'C';
export const employedOn = (s, date) => (!s.joined || s.joined <= date) && (!s.left || s.left >= date);

/* Statuses: P present, H half day, C contract work only, A absent, O off, '' not marked.
   offPay: { 'YYYY-MM': days } unused offs an owner agreed to pay for. */
export function monthPay({ staff, terms, records, rates, advances, offPay = {}, settings = {}, ym }) {
  const dim = daysInMonth(ym);
  const byDate = Object.fromEntries((records || []).map(r => [r.date, r]));
  const out = { days: [], present: 0, half: 0, short: 0, hold: 0, noWork: 0, absent: 0, off: 0, contractDays: 0, unmarked: 0, unmarkedDays: [], hours: 0, agreed: 0, kg: 0, wage: 0, contract: 0, extra: 0, extraDays: 0, unused: 0, askOffs: 0, deduction: 0, unpaidLeave: 0, issues: [] };
  const end = settings.today || '9999'; let lastMonthly = null, employed = 0;

  for (const date of monthDates(ym)) {
    const here = employedOn(staff, date), off = weeklyOff(staff, date); if (here && date >= (settings.start || '')) employed++;
    // A weekly off needs no marking: with nothing entered, the day counts as Off.
    const r = byDate[date] || {}, st = r.status || (off && here && date <= end && date >= (settings.start || '') ? 'O' : '');
    const t = at(terms, date);
    if (!st) { if (here && date <= end && date >= (settings.start || '')) { out.unmarked++; out.unmarkedDays.push(date); } continue; }
    if (!t) { out.issues.push(`${date}: no salary set`); continue; }
    const rate = Number(t.rate) || 0;
    const day = { date, status: st, in: r.in || '', out: r.out || '', hours: 0, kg: 0, wage: 0, contract: 0, extra: 0, off, mixed: false, work: [] };
    // One day's pay, and the hours it is for.
    const div = Number(settings.divisor) || dim, one = t.type === 'monthly' ? rate / div : rate;

    if (t.type === 'monthly') { day.wage = rate / dim; lastMonthly = t; }
    if (isWorking(st)) {
      day.hours = hours(r.in, r.out);
      // Without both times nothing is paid yet. The day counts as soon as the missing time is filled.
      const plan = at(staff.hoursHist, date) || { start: '09:00', end: '18:00' };
      day.mixed = isMixed(r); day.noSpell = day.mixed && !!settings.needTimes && !r.spells?.length;
      day.hold = !!settings.needTimes && (!r.in || !r.out) || day.noSpell;
      day.noWork = !!settings.needTimes && st === 'C' && !day.hold && !r.work?.length && !r.none;
      if (day.noWork) out.noWork++;
      day.short = t.type !== 'hourly' && tooShort(r, settings.minMins?.(date) || 0);
      if (day.hold) out.hold++; else if (day.short) out.short++; else if (st === 'P' || day.mixed) out.present++; else if (st === 'H') out.half++; else out.contractDays++;
      if (st === 'P' && !day.short && r.in && r.out) out.agreed += day.hours - hours(plan.start, plan.end);
      if (day.mixed && !day.hold) {
        // Paid by the hour for factory work, never more than one day's pay, plus the full rate for every kg.
        day.spells = r.spells || []; day.roastHours = roastHours(day.spells); day.factoryHours = Math.max(0, day.hours - day.roastHours);
        day.hourRate = t.type === 'hourly' ? rate : one / (hours(plan.start, plan.end) || 24);
        const pay = day.factoryHours * day.hourRate, got = t.type === 'hourly' ? pay : Math.min(one, pay);
        // On a weekly off the salary is already earned, so this comes on top.
        if (t.type === 'monthly' && off) day.extra = got; else day.wage = got;
      } else if (st !== 'C') {
        if (t.type === 'hourly') {
          day.wage = day.hours * rate;
          if (!day.hold && (!r.in || !r.out)) out.issues.push(`${date}: in or out time missing`);
        } else if (t.type === 'daily' || t.type === 'contract') day.wage = day.short ? 0 : st === 'H' ? rate / 2 : rate;
        else if (off && !day.short && !day.hold) day.extra = st === 'H' ? one / 2 : one;
      }
      for (const w of r.work || []) {
        const kg = Number(w.kg) || 0;
        if (!w.item || !kg || day.hold) continue;
        const own = t.itemRates?.[w.item];
        const rr = own !== undefined && own !== '' && own !== null ? Number(own) : Number(at(rates[w.item], date)?.rate) || 0;
        if (!rr) out.issues.push(`${date}: no rate for an item`);
        day.kg += kg;
        const amt = kg * rr;
        day.contract += amt;
        day.work.push({ item: w.item, kg, rate: rr, amt });
      }
      if (day.hold) { day.wage = 0; if (date <= (settings.today || '')) out.issues.push(`${date}: ${day.noSpell ? 'roasting' : ''} time missing, pay on hold`.replace(':  ', ': ')); }
    } else if (st === 'A') out.absent++; else if (st === 'O') out.off++;

    out.hours += day.hours; out.kg += day.kg; out.wage += day.wage; out.contract += day.contract; out.extra += day.extra; if (day.extra) out.extraDays += st === 'H' && !day.mixed ? .5 : 1;
    out.days.push(day);
  }

  // Monthly staff: offs agreed at joining are paid. Days beyond them are cut, and unused ones are paid only if an owner agrees.
  if (lastMonthly) {
    const list = out.days.filter(d => at(terms, d.date).type === 'monthly'), one = (Number(lastMonthly.rate) || 0) / (Number(settings.divisor) || dim), offs = Number(lastMonthly.offs) || 0;
    // A contract-only day is not covered by the salary, so it is neither paid nor counted as leave. A weekly off stays paid.
    for (const d of list) if (d.status === 'C' && !d.off) { out.wage -= d.wage; d.wage = 0; }
    const leave = list.reduce((n, d) => n + (d.off || d.mixed ? 0 : d.status === 'A' || d.status === 'O' || d.short ? 1 : d.status === 'H' ? .5 : 0), 0);
    out.unpaidLeave = Math.max(0, leave - offs);
    out.deduction = Math.min(out.wage, out.unpaidLeave * one);
    // Known only when the month is over and every day is finished. Joining or leaving in between, or contract-only days, make it smaller.
    if (end >= monthDates(ym).at(-1) && !out.unmarked && !out.hold) {
      const onSalary = employed - list.filter(d => d.status === 'C' && !d.off).length;
      out.unused = Math.max(0, Math.round(offs * onSalary / dim * 2) / 2 - leave);
    }
    if (out.unused) {
      if (offPay[ym] === undefined) out.askOffs = out.unused;
      const n = Math.min(out.unused, Number(offPay[ym]) || 0); out.extraDays += n; out.extra += n * one;
    }
    out.oneDay = one;
  }
  if (out.wage > 0 && lastMonthly && !out.present && !out.half && !out.contractDays && out.days.length > 5) out.issues.push('No day worked this month, please check the salary');
  out.advance = (advances || []).reduce((n, a) => n + (Number(a.amount) || 0), 0);
  out.gross = Math.round(out.wage + out.contract + out.extra - out.deduction);
  out.net = out.gross - out.advance;
  return out;
}
