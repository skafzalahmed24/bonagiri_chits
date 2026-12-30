/**
 * Penalty and date-only helpers shared by the penalty scheduler, instalment
 * generation and the late-join preview, so all three agree on the rate and on
 * what "a day overdue" means.
 *
 * Dates are handled as 'YYYY-MM-DD' strings and counted with Date.UTC, never with
 * local midnights: mixing local time with toISOString() shifts dates by a day in IST.
 */

/**
 * The group's penalty rate: penality_for_nps, or penality_for_ps once the ticket has won. It is a percentage of the
 * unpaid instalment amount PER MONTH of 30 days (owner decision 29 Dec 2026, tester sheet row 134; it replaces the
 * per-day meaning of decision P1, 27 Sep 2026). A blank or zero rate means no penalty.
 */
const PENALTY_DAYS_PER_MONTH = 30;
const penaltyPercentFor = (group, isPrized) => (isPrized
  ? (parseFloat(group.penality_for_ps) || 0)
  : (parseFloat(group.penality_for_nps) || 0));

/**
 * Penalty for a number of days late = instalment x % / 30 x days, in whole rupees (the apps read some totals that
 * include penalty as whole numbers). Example: 10,000 at 3% for 10 days = 100.
 */
const penaltyForDays = (group, isPrized, dueAmount, days) =>
  Math.round(((parseFloat(dueAmount) || 0) * penaltyPercentFor(group, isPrized) * Math.max(0, Number(days) || 0)) / (100 * PENALTY_DAYS_PER_MONTH));

/**
 * What the scheduler adds when `days` more days have passed after `daysCharged` days. It is the difference between
 * the two totals, so a daily run and one catch-up run end on the same penalty (rounding each day would drift).
 */
const penaltyIncrement = (group, isPrized, dueAmount, daysCharged, days) => {
  const before = Math.max(0, Number(daysCharged) || 0);
  return Math.max(0, penaltyForDays(group, isPrized, dueAmount, before + days) - penaltyForDays(group, isPrized, dueAmount, before));
};

/**
 * How the penalty still owed on one instalment is explained: "₹X per day × N days = ₹Y total penalty" (the client's
 * wording, tester sheet row 132). X is the real daily rate (instalment x % / 30) when that is the sum that was charged.
 * After a part payment, a waiver or a late-joining charge no such rate exists, so X is then the amount owed spread over
 * the days late: the sentence always adds up.
 */
const penaltyBreakdown = (group, dueAmount, days, owed) => {
  const amount = Math.round((Number(owed) || 0) * 100) / 100;
  if (amount <= 0) return { daily: 0, text: null };
  const late = Math.max(0, Number(days) || 0);
  const s = late === 1 ? '' : 's';
  for (const isPrized of [false, true]) {
    const daily = ((parseFloat(dueAmount) || 0) * penaltyPercentFor(group, isPrized)) / (100 * PENALTY_DAYS_PER_MONTH);
    if (daily > 0 && late > 0 && Math.abs(daily * late - amount) <= 0.5) {
      const shown = Math.round(daily * 100) / 100;
      return { daily: shown, text: `₹${shown} per day × ${late} day${s} = ₹${amount.toFixed(2)} total penalty` };
    }
  }
  if (late <= 0) return { daily: 0, text: `₹${amount.toFixed(2)}` };
  const spread = Math.round((amount / late) * 100) / 100;
  return { daily: spread, text: `₹${spread} per day × ${late} day${s} = ₹${amount.toFixed(2)} total penalty` };
};

/** Any date value (DATEONLY string, timestamp string or Date) → 'YYYY-MM-DD'. */
const toDateStr = (value) => {
  if (!value) return null;
  if (typeof value === 'string') return value.slice(0, 10);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
};

const toUTC = (dateStr) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

/** Whole days from a to b ('YYYY-MM-DD'); negative when b is earlier. */
const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 86400000);

/**
 * Days late as every screen shows them (tester sheet row 114): due date to `asOn`. The saved `over_due_days_count` is the
 * scheduler's own counter and can be too high (an old fault, or a test business date moved forward and back), so it is not
 * shown. It is used only for an instalment already paid with just its penalty open, where the count stopped at the payment.
 */
const daysLate = (inst, asOn, instalmentOwed = true) => {
  const due = toDateStr(inst && inst.due_date);
  // A moment in time is taken as the day in India, as in the reports; the server clock runs in UTC.
  const on = asOn instanceof Date ? asOn.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : toDateStr(asOn);
  if (!due || !on) return 0;
  const days = Math.max(0, daysBetween(due, on));
  const saved = Number(inst.over_due_days_count) || 0;
  return !instalmentOwed && saved > 0 ? Math.min(saved, days) : days;
};

/** 'YYYY-MM-DD' plus n days. */
const addDays = (dateStr, n) => new Date(toUTC(dateStr) + n * 86400000).toISOString().slice(0, 10);

module.exports = { penaltyForDays, penaltyIncrement, penaltyPercentFor, penaltyBreakdown, toDateStr, daysBetween, daysLate, addDays };
