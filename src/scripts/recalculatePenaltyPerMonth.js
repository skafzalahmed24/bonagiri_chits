/**
 * One-time repair for tester sheet row 134 (29 Dec 2026): the group's penalty % is now per month of 30 days, not per
 * day. The scheduler only ever ADDS to a stored penalty, so unpaid penalties from the old rule would stay about 30
 * times too high. This works each one out again with the new formula.
 *
 *   node src/scripts/recalculatePenaltyPerMonth.js            shows what would change, writes nothing
 *   node src/scripts/recalculatePenaltyPerMonth.js --apply    writes it, all or nothing
 *
 * What it keeps: the number of days already charged (but never more than there are between the due date and the last
 * charge: an old scheduler fault left counts such as 68,408 days on an instalment 233 days late), a late-joining penalty chosen by the office, waivers, and every
 * penalty already paid (nothing is refunded; the instalment then simply owes no more penalty). A penalty never goes up,
 * and running it twice changes nothing the second time.
 */
const { ChitsInstallment, Enrollment, ChitsGroup, CustomerPayment, PenaltyWaiver, sequelize } = require('../models');
const { Op } = require('sequelize');
const { ticketWin } = require('../utils/jointHolders');
const { penaltyIncrement, toDateStr, addDays, daysBetween } = require('../utils/penalty');
const SystemSettingsService = require('../services/systemSettingsService');

const APPLY = process.argv.includes('--apply');
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

(async () => {
  const installments = await ChitsInstallment.findAll({
    where: { penalty_amount: { [Op.gt]: 0 } },
    include: [{ model: Enrollment, as: 'enrollment', required: true, include: [{ model: ChitsGroup, as: 'group', required: true }] }],
    order: [['enrollment_id', 'ASC'], ['installment_no', 'ASC']],
  });
  const ids = installments.map((i) => i.id);
  const payments = ids.length ? await CustomerPayment.findAll({ where: { chits_installment_id: ids, payment_status: [0, 1] }, attributes: ['chits_installment_id', 'received_amount', 'penalty_paid', 'payment_date', 'createdAt', 'payment_status'], raw: true }) : [];
  const waivers = ids.length ? await PenaltyWaiver.findAll({ where: { chits_installment_id: ids }, attributes: ['chits_installment_id', 'amount'], raw: true }) : [];
  const by = (rows) => rows.reduce((m, r) => { (m[r.chits_installment_id] ||= []).push(r); return m; }, {});
  const paysOf = by(payments);
  const waivedOf = by(waivers);

  const wins = new Map();
  const catchUpCount = new Map();
  const perCompany = {};
  const rates = {};
  const changes = [];
  // Only for rows without a last charge date: the later of the real date and the business date (test tool).
  const today = [toDateStr(await SystemSettingsService.getBusinessDate()), toDateStr(new Date())].sort().pop();
  let wrongCounts = 0;
  for (const inst of installments) {
    const { enrollment } = inst;
    const { group } = enrollment;
    if (!wins.has(enrollment.id)) wins.set(enrollment.id, await ticketWin(enrollment));
    const win = wins.get(enrollment.id);
    const wonOn = win ? toDateStr(win.auction_date) : null;
    const pays = paysOf[inst.id] || [];
    const paidPenalty = r2(pays.filter((p) => p.payment_status === 1).reduce((s, p) => s + Number(p.penalty_paid || 0), 0));
    const before = r2(inst.penalty_amount);
    const owedBefore = r2(Math.max(0, before - paidPenalty));
    if (owedBefore <= 0) continue; // settled: paid penalties are left exactly as they were

    // The late-joining penalty the office fixed: the stored total, spread over the instalments due on the joining date.
    let fixed = 0;
    const joined = toDateStr(enrollment.enrollment_date);
    if (Number(enrollment.late_join_penalty_amount) > 0 && joined && inst.due_date <= joined) {
      if (!catchUpCount.has(enrollment.id)) catchUpCount.set(enrollment.id, await ChitsInstallment.count({ where: { enrollment_id: enrollment.id, due_date: { [Op.lte]: joined } } }));
      fixed = r2(Number(enrollment.late_join_penalty_amount) / catchUpCount.get(enrollment.id));
    }

    // The days already charged, ending on the last day the scheduler charged. A part payment lowers the unpaid amount
    // from its own date, and the prized rate counts from the auction date, as the scheduler did.
    const counted = Number(inst.over_due_days_count) || 0;
    const lastCharged = toDateStr(inst.penalty_last_applied_date);
    const days = Math.min(counted, Math.max(0, daysBetween(inst.due_date, lastCharged || today)));
    if (days < counted) wrongCounts += 1;
    const last = lastCharged || addDays(inst.due_date, days);
    let accrued = 0;
    for (let n = 0; n < days; n += 1) {
      const day = addDays(last, n + 1 - days);
      const paidByThen = pays.filter((p) => (toDateStr(p.payment_date) || toDateStr(p.createdAt)) <= day).reduce((s, p) => s + Number(p.received_amount || 0), 0);
      const unpaid = Math.max(0, Number(inst.payable_amount) - paidByThen);
      accrued += penaltyIncrement(group, !!wonOn && day >= wonOn, unpaid, n, 1);
    }

    const waived = (waivedOf[inst.id] || []).reduce((s, w) => s + Number(w.amount), 0);
    const worked = Math.max(paidPenalty, r2(fixed + accrued - waived));
    const after = Math.min(before, worked);
    const c = (perCompany[group.company_id] ||= { instalments: 0, changed: 0, owed_before: 0, owed_after: 0 });
    c.instalments += 1;
    c.owed_before = r2(c.owed_before + owedBefore);
    c.owed_after = r2(c.owed_after + Math.max(0, after - paidPenalty));
    rates[group.id] = { group: group.group_name, nps: Number(group.penality_for_nps) || 0, ps: Number(group.penality_for_ps) || 0 };
    if (Math.abs(after - before) > 0.004) { c.changed += 1; changes.push({ inst, before, after, days, group: group.group_name, ticket: enrollment.group_position_number }); }
  }

  console.log(APPLY ? 'APPLYING' : 'DRY RUN, nothing is written');
  console.table(perCompany);
  console.log(`Instalments whose stored day count was too high: ${wrongCounts}`);
  console.log('Penalty % of the groups concerned (now per month). A rate below 0.5 was probably typed as a daily rate:');
  console.table(Object.values(rates));
  console.log('First changes:');
  console.table(changes.slice(0, 15).map(({ inst, ...c }) => ({ ...c, instalment: inst.installment_no, amount: Number(inst.payable_amount) })));

  if (APPLY && changes.length) {
    await sequelize.transaction(async (transaction) => {
      for (const { inst, before, after } of changes) {
        // Only when the stored penalty is still the one read above: the scheduler may have run meanwhile.
        const [n] = await ChitsInstallment.update({ penalty_amount: after }, { where: { id: inst.id, penalty_amount: before }, transaction });
        if (n !== 1) throw new Error(`Instalment ${inst.id} changed while this was running. Nothing was saved; run it again.`);
      }
    });
    console.log(`Updated ${changes.length} instalments.`);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
