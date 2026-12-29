const { CashNoteMovement, CashDenomination, CustomerPayment } = require('../models');
const { Op } = require('sequelize');
const { MoneyRuleError } = require('../utils/moneyControls');

/**
 * Notes held by the company (tester sheet row 132): the last saved cash count plus every cash entry after it.
 * Every service that moves a CASH account calls syncCashNotes in the same transaction. Rows are only added, never
 * changed: an edit or a cancellation adds the opposite row, so a count saved in between stays right.
 */
const NOTE_VALUES = [2000, 500, 200, 100, 50, 20, 10, 5, 2, 1];
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const valueOf = (notes) => round2(NOTE_VALUES.reduce((s, v) => s + v * (Number(notes[v]) || 0), Number(notes.coins) || 0));
const scale = (notes, sign) => {
  const out = {};
  [...NOTE_VALUES, 'coins'].forEach((k) => { if (Number(notes[k])) out[k] = round2(sign * Number(notes[k])); });
  return out;
};

/** { "500": "2", coins: 3.5 } as typed -> numbers; null when nothing was typed. */
function readNotes(raw) {
  let given = raw;
  if (typeof given === 'string') { try { given = JSON.parse(given); } catch { return null; } }
  if (Array.isArray(given)) given = Object.fromEntries(given.map((d) => [d && (d.note ?? d.denomination), d && d.count]));
  if (!given || typeof given !== 'object') return null;
  const out = {};
  for (const v of NOTE_VALUES) {
    const n = Number(given[v]);
    if (Number.isInteger(n) && n > 0) out[v] = n;
  }
  if (Number(given.coins) > 0) out.coins = round2(given.coins);
  return Object.keys(out).length ? out : null;
}

const inWords = (n) => `₹${round2(n).toFixed(2)}`;

/**
 * Records what one entry does to the company's cash.
 * @param {object} p
 * @param {string} p.sourceType  'receipt' | 'prize_payment' | 'expenditure' | ... (with sourceId it names the entry)
 * @param {{account: object, amount: number}|null} p.old   the entry before this change (null for a new one); amount signed, + in, - out
 * @param {{account: object, amount: number, notes: any}|null} p.next  the entry after it (null when cancelled)
 * @param {boolean} [p.strict=true]  note counts that do not add up are refused; false = kept as cash without note counts
 */
async function syncCashNotes({ companyId, sourceType, sourceId, date, old = null, next = null, byName = null, strict = true, transaction }) {
  const isCash = (e) => !!e && !!e.account && e.account.account_type === 'CASH' && round2(e.amount) !== 0;
  const target = isCash(next) ? { accountId: next.account.id, amount: round2(next.amount), notes: readNotes(next.notes) } : null;
  if (target && target.notes && Math.abs(valueOf(target.notes) - Math.abs(target.amount)) > 0.005) {
    if (strict) throw new MoneyRuleError(`The notes add up to ${inWords(valueOf(target.notes))} but the cash amount is ${inWords(Math.abs(target.amount))}.`, 'CASH_NOTES');
    target.notes = null;
  }

  // What is recorded now: the sum of this entry's rows, or the entry itself when it is older than this feature.
  const key = { company_id: companyId, source_type: sourceType, source_id: String(sourceId) };
  const rows = await CashNoteMovement.findAll({ where: key, order: [['id', 'ASC']], transaction });
  let current = null;
  if (rows.length) {
    const sum = {};
    let amount = 0;
    rows.forEach((r) => {
      amount += Number(r.amount);
      Object.entries(r.notes || {}).forEach(([k, n]) => { sum[k] = round2((sum[k] || 0) + Number(n)); });
    });
    const notes = scale(sum, 1);
    if (round2(amount) !== 0) current = { accountId: rows[rows.length - 1].account_id, amount: round2(amount), notes: Object.keys(notes).length ? notes : null };
  } else if (isCash(old)) {
    current = { accountId: old.account.id, amount: round2(old.amount), notes: null };
  }

  if (current && target) {
    const sameMoney = current.amount === target.amount && Number(current.accountId) === Number(target.accountId);
    const wanted = target.notes && scale(target.notes, Math.sign(target.amount));
    const sameNotes = !wanted || JSON.stringify(wanted) === JSON.stringify(current.notes);
    if (sameMoney && sameNotes) return; // nothing changed, or the counts were not sent again
  }

  const row = (accountId, amount, notes, day) => CashNoteMovement.create({
    ...key, account_id: accountId, movement_date: day, amount, notes, created_by_name: byName,
  }, { transaction });
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  if (current) await row(current.accountId, round2(-current.amount), current.notes && scale(current.notes, -1), today);
  if (target) await row(target.accountId, target.amount, target.notes && scale(target.notes, Math.sign(target.amount)), String(date || today).slice(0, 10));
}

/**
 * A cancelled cash receipt takes its notes back out. An agent collection was counted once for the whole submission.
 * While other receipts of it still stand, nobody knows which notes were this one's share, so the part leaves as cash
 * without note counts; the receipt that empties the submission takes all of its note counts out with it.
 */
async function removeReceiptCash({ companyId, receipt, account, amount, byName, transaction }) {
  if (receipt.collection_agent_amount_id) {
    const key = { company_id: companyId, source_type: 'agent_collection', source_id: String(receipt.collection_agent_amount_id) };
    const rows = await CashNoteMovement.findAll({ where: key, order: [['id', 'ASC']], transaction });
    if (rows.length) {
      // Parts cancelled before 29 Dec 2026 were recorded under the receipt instead of the submission.
      const parts = await CustomerPayment.findAll({ where: { collection_agent_amount_id: receipt.collection_agent_amount_id }, attributes: ['id'], transaction });
      const earlier = await CashNoteMovement.findAll({
        where: { company_id: companyId, source_type: 'receipt', source_id: { [Op.in]: parts.map((p) => String(p.id)) } }, transaction,
      });
      const all = [...rows, ...earlier];
      const left = round2(all.reduce((s, r) => s + Number(r.amount), 0) - round2(amount));
      const notes = {};
      if (Math.abs(left) < 0.005) {
        all.forEach((r) => Object.entries(r.notes || {}).forEach(([k, n]) => { notes[k] = round2((notes[k] || 0) + Number(n)); }));
      }
      const out = scale(notes, -1);
      await CashNoteMovement.create({
        ...key, account_id: account.id, movement_date: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
        amount: round2(-amount), notes: Object.keys(out).length ? out : null, created_by_name: byName,
      }, { transaction });
      return;
    }
  }
  await syncCashNotes({ companyId, sourceType: 'receipt', sourceId: receipt.id, old: { account, amount }, byName, transaction });
}

/**
 * Notes held on a date: the last count saved for that date or earlier, plus the cash entries after it.
 * `without_notes` is cash that moved with no note counts, so the count of each note cannot include it.
 */
async function notesHeld({ companyId, onDate }) {
  const count = await CashDenomination.findOne({ where: { company_id: companyId, count_date: { [Op.lte]: onDate } }, order: [['count_date', 'DESC']] });
  const moves = await CashNoteMovement.findAll({
    where: {
      company_id: companyId,
      movement_date: { [Op.lte]: onDate },
      ...(count && { [Op.or]: [{ created_at: { [Op.gt]: count.updatedAt } }, { movement_date: { [Op.gt]: count.count_date } }] }),
    },
    attributes: ['amount', 'notes'],
    raw: true,
  });
  if (!count && !moves.length) return null;

  const held = Object.fromEntries(NOTE_VALUES.map((v) => [v, count ? Number(count[`notes_${v}`]) || 0 : 0]));
  let coins = count ? Number(count.coins_amount) || 0 : 0;
  let cashIn = 0;
  let cashOut = 0;
  let withoutNotes = 0;
  moves.forEach((m) => {
    const amount = Number(m.amount) || 0;
    if (amount > 0) cashIn += amount; else cashOut -= amount;
    withoutNotes += amount - (m.notes ? valueOf(m.notes) : 0);
    if (!m.notes) return;
    NOTE_VALUES.forEach((v) => { held[v] += Number(m.notes[v]) || 0; });
    coins += Number(m.notes.coins) || 0;
  });
  return {
    ...Object.fromEntries(NOTE_VALUES.map((v) => [`notes_${v}`, held[v]])),
    coins_amount: round2(coins),
    total_amount: valueOf({ ...held, coins }),
    count_date: count ? count.count_date : null,
    counted_total: count ? round2(count.total_amount) : null,
    cash_in: round2(cashIn),
    cash_out: round2(cashOut),
    without_notes: round2(withoutNotes),
  };
}

module.exports = { syncCashNotes, removeReceiptCash, notesHeld, readNotes, NOTE_VALUES };
