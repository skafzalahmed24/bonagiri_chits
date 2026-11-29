const { sequelize } = require('../models');

/**
 * Next receipt number per financial year (April–March):
 * RCT/{FY}/{6-digit sequence}, e.g. RCT/2026-27/000001 (docs/MONEY_FLOW_BATCH2_3.md §2.5).
 *
 * Sequence allocation is serialized with a transaction-scoped PostgreSQL advisory lock
 * on the financial year. Numbers are globally unique across all companies to prevent
 * duplicate-key violations against customer_payments.receipt_number unique constraint.
 */
const financialYear = (date = new Date()) => {
  const ist = new Date(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const y = ist.getFullYear();
  const start = ist.getMonth() >= 3 ? y : y - 1; // April is month 3
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
};

const GLOBAL_COMPANY_UUID = '00000000-0000-0000-0000-000000000000';

const generateReceiptNumber = async (companyId, transaction) => {
  if (!companyId) throw new Error('Receipt number needs the company.');
  if (!transaction) throw new Error('Receipt number must be issued inside a transaction.');
  const finYear = financialYear();

  // 1. Transaction-scoped advisory lock serializes receipt allocation per financial year.
  // Held until caller commits or rolls back.
  await sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:lockKey))', {
    replacements: { lockKey: `receipt-seq-${finYear}` },
    transaction
  });

  // 2. Determine highest sequence already allocated or recorded for this FY
  const [maxSeqRows] = await sequelize.query(
    `SELECT MAX(last_number) as max_seq FROM receipt_sequences WHERE fin_year = :finYear`,
    { replacements: { finYear }, transaction }
  );
  let maxSeq = parseInt(maxSeqRows[0]?.max_seq, 10) || 0;

  const [maxCpRows] = await sequelize.query(
    `SELECT receipt_number FROM customer_payments 
     WHERE receipt_number LIKE :pattern 
     ORDER BY receipt_number DESC LIMIT 1`,
    { replacements: { pattern: `RCT/${finYear}/%` }, transaction }
  );
  if (maxCpRows.length > 0 && maxCpRows[0].receipt_number) {
    const parts = maxCpRows[0].receipt_number.split('/');
    const lastNum = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(lastNum) && lastNum > maxSeq) {
      maxSeq = lastNum;
    }
  }

  // 3. Atomically upsert global sequence row
  const [rows] = await sequelize.query(
    `INSERT INTO receipt_sequences (company_id, fin_year, last_number, "createdAt", "updatedAt")
     VALUES (:globalId, :finYear, :nextNum, now(), now())
     ON CONFLICT (company_id, fin_year)
     DO UPDATE SET last_number = GREATEST(receipt_sequences.last_number, :maxSeq) + 1, "updatedAt" = now()
     RETURNING last_number`,
    {
      replacements: {
        globalId: GLOBAL_COMPANY_UUID,
        finYear,
        nextNum: maxSeq + 1,
        maxSeq
      },
      transaction
    }
  );

  let allocatedNum = rows[0].last_number;

  // 4. Update the calling company's sequence row for traceability
  if (companyId !== GLOBAL_COMPANY_UUID) {
    await sequelize.query(
      `INSERT INTO receipt_sequences (company_id, fin_year, last_number, "createdAt", "updatedAt")
       VALUES (:companyId, :finYear, :allocatedNum, now(), now())
       ON CONFLICT (company_id, fin_year)
       DO UPDATE SET last_number = :allocatedNum, "updatedAt" = now()`,
      { replacements: { companyId, finYear, allocatedNum }, transaction }
    );
  }

  // 5. Collision safety guarantee against customer_payments
  let candidate = `RCT/${finYear}/${String(allocatedNum).padStart(6, '0')}`;
  const [existing] = await sequelize.query(
    `SELECT id FROM customer_payments WHERE receipt_number = :candidate LIMIT 1`,
    { replacements: { candidate }, transaction }
  );

  if (existing.length > 0) {
    const [latest] = await sequelize.query(
      `SELECT receipt_number FROM customer_payments WHERE receipt_number LIKE :pattern ORDER BY receipt_number DESC LIMIT 1`,
      { replacements: { pattern: `RCT/${finYear}/%` }, transaction }
    );
    const parts = latest[0]?.receipt_number?.split('/') || [];
    allocatedNum = (parseInt(parts[parts.length - 1], 10) || allocatedNum) + 1;
    candidate = `RCT/${finYear}/${String(allocatedNum).padStart(6, '0')}`;

    await sequelize.query(
      `UPDATE receipt_sequences SET last_number = :allocatedNum, "updatedAt" = now()
       WHERE company_id = :globalId AND fin_year = :finYear`,
      { replacements: { allocatedNum, globalId: GLOBAL_COMPANY_UUID, finYear }, transaction }
    );
  }

  return candidate;
};

module.exports = { generateReceiptNumber, financialYear };
