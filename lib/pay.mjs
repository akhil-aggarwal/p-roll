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

// True when a wage or salary day is too short to be paid. Needs both times. An owner can allow it ('paid').
export const tooShort = (r, minMins) => minMins > 0 && (r.status === 'P' || r.status === 'H') && !!r.in && !!r.out && r.auto !== 'paid' && hours(r.in, r.out) * 60 < minMins;

export const isWorking = s => s === 'P' || s === 'H' || s === 'C';
export const employedOn = (s, date) => (!s.joined || s.joined <= date) && (!s.left || s.left >= date);

/* Statuses: P present, H half day, C contract work only, A absent, O off, '' not marked.
   shares: { 'YYYY-MM-DD': pct } for one day, { 'YYYY-MM': pct } for the whole month. */
export function monthPay({ staff, terms, records, rates, advances, shares = {}, settings = {}, ym }) {
  const dim = daysInMonth(ym);
  const byDate = Object.fromEntries((records || []).map(r => [r.date, r]));
  const out = { days: [], present: 0, half: 0, short: 0, absent: 0, off: 0, contractDays: 0, unmarked: 0, unmarkedDays: [], hours: 0, agreed: 0, kg: 0, wage: 0, contract: 0, deduction: 0, unpaidLeave: 0, issues: [] };
  let lastMonthly = null;

  for (const date of monthDates(ym)) {
    const r = byDate[date], st = r?.status || '';
    const t = at(terms, date);
    if (!st) { if (employedOn(staff, date) && date <= (settings.today || '9999') && date >= (settings.start || '')) { out.unmarked++; out.unmarkedDays.push(date); } continue; }
    if (!t) { out.issues.push(`${date}: no salary set`); continue; }
    const rate = Number(t.rate) || 0;
    const day = { date, status: st, in: r.in || '', out: r.out || '', hours: 0, kg: 0, wage: 0, contract: 0, mixed: false, share: 100, work: [] };

    if (t.type === 'monthly') { day.wage = rate / dim; lastMonthly = t; }
    if (isWorking(st)) {
      day.hours = hours(r.in, r.out);
      day.short = t.type !== 'hourly' && tooShort(r, settings.minMins?.(date) || 0);
      if (day.short) out.short++; else if (st === 'P') out.present++; else if (st === 'H') out.half++; else out.contractDays++;
      const plan = at(staff.hoursHist, date);
      if (st === 'P' && !day.short && plan && r.in && r.out) out.agreed += day.hours - hours(plan.start, plan.end);
      if (st !== 'C') {
        if (t.type === 'hourly') {
          day.wage = day.hours * rate;
          if (!r.in || !r.out) out.issues.push(`${date}: in or out time missing`);
        } else if (t.type === 'daily' || t.type === 'contract') day.wage = day.short ? 0 : st === 'H' ? rate / 2 : rate;
      }
      // Wage plus contract on one day: contract is paid at the mixed-day share. With no wage that day, it is paid in full.
      day.mixed = st !== 'C' && rate > 0 && !day.short;
      if (day.mixed) day.share = Number(shares[date] ?? shares[ym] ?? t.share ?? 50);
      for (const w of r.work || []) {
        const kg = Number(w.kg) || 0;
        if (!w.item || !kg) continue;
        const own = t.itemRates?.[w.item];
        const rr = own !== undefined && own !== '' && own !== null ? Number(own) : Number(at(rates[w.item], date)?.rate) || 0;
        if (!rr) out.issues.push(`${date}: no rate for an item`);
        day.kg += kg;
        const amt = kg * rr * day.share / 100;
        day.contract += amt;
        day.work.push({ item: w.item, kg, rate: rr, amt });
      }
      if (!day.kg) day.mixed = false;
    } else if (st === 'A') out.absent++; else if (st === 'O') out.off++;

    out.hours += day.hours; out.kg += day.kg; out.wage += day.wage; out.contract += day.contract;
    out.days.push(day);
  }

  // Monthly staff: offs agreed at joining are paid; only days beyond them are cut.
  if (lastMonthly) {
    const monthlyDays = out.days.filter(d => at(terms, d.date).type === 'monthly');
    // A contract-only day is not covered by the salary, so it is neither paid nor counted as leave.
    for (const d of monthlyDays) if (d.status === 'C') { out.wage -= d.wage; d.wage = 0; }
    const leave = monthlyDays.reduce((n, d) => n + (d.status === 'A' || d.status === 'O' || d.short ? 1 : d.status === 'H' ? .5 : 0), 0);
    out.unpaidLeave = Math.max(0, leave - (Number(lastMonthly.offs) || 0));
    const div = Number(settings.divisor) || dim;
    out.deduction = Math.min(out.wage, out.unpaidLeave * (Number(lastMonthly.rate) || 0) / div);
  }
  if (out.wage > 0 && lastMonthly && !out.present && !out.half && !out.contractDays && out.days.length > 5) out.issues.push('No day worked this month, please check the salary');
  out.advance = (advances || []).reduce((n, a) => n + (Number(a.amount) || 0), 0);
  out.gross = Math.round(out.wage + out.contract - out.deduction);
  out.net = out.gross - out.advance;
  return out;
}
