/**
 * The Payment Mode a report shows for one receipt (tester sheet row 147). Office receipts paid by cheque, D.D. or
 * RTGS/NEFT are stored with payment_mode 5, so the code alone cannot be shown as "Mixed": the mode picked on the form
 * (`receipt_mode`) comes first, then the amounts. "Mixed" means more than one of cash, UPI and bank really came in.
 * `names` holds the report's own wording for the codes. Same rule as receiptModeLabel() in the web app.
 */
const PICKED = { CASH: 'Cash', UPI: 'UPI', CHEQUE: 'Cheque', DD: 'D.D.', RTGS_NEFT: 'RTGS/NEFT' };

const receiptModeName = (p, names, fallback = 'Other') => {
  if (PICKED[p.receipt_mode]) return PICKED[p.receipt_mode];
  const code = Number(p.payment_mode);
  if (code !== 5) return names[code] || fallback;
  const [cash, upi, bank] = [p.cash_amount, p.upi_amount, p.bank_amount].map((v) => Number(v) > 0);
  if (Number(cash) + Number(upi) + Number(bank) > 1) return 'Mixed';
  if (bank) return p.cheque_number ? 'Cheque' : 'Bank';
  if (cash) return 'Cash';
  if (upi) return 'UPI';
  return 'Others';
};

module.exports = { receiptModeName };
