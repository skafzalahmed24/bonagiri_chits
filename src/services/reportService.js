const {
  AgentTargetEntry,
  Company,
  City,
  Area,
  Route,
  ChitsGroup,
  Auction,
  SuitFileInformation,
  PaymentAccount,
  CustomerPayment,
  AccountingVoucher,
  AccountingVoucherLine,
  SelfTransfer,
  BorrowRepay,
  OutgoingPayment,
  Expenditure,
  CollectionAgentAmount,
  Member,
  ChitsInstallment,
  Enrollment,
  EnrollmentJointHolder,
  MemberAdvance,
  AdvanceRefund,
  PrizePayment,
  HistoryBusinessAgent,
  ConfigureBusinessAgentCommission,
  PenaltyWaiver,
  sequelize,
} = require('../models');
const { getGroupStartDate } = require('./adminService');
const { Op } = require('sequelize');
const { commissionEarned, chitValueOf } = require('../utils/commissionEarned');
const { daysLate } = require('../utils/penalty');
const { receiptModeName } = require('../utils/receiptMode');
const { prizedTicketIds, holderNamesByEnrollment, holderDuesByEnrollment } = require('../utils/jointHolders');
const { lastInstalmentDate, dividendMonthOf } = require('../utils/schemeHelpers');

/** Today as yyyy-mm-dd by the business date (the real India date unless the dev test tool moved it). */
const businessDateStr = async () => {
  const bd = await require('./systemSettingsService').getBusinessDate();
  return new Date(bd).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
};

// CustomerPayment has no company_id column; scope it through installment -> enrollment.
const companyPaymentInclude = (company_id) => [{
  model: ChitsInstallment,
  as: 'installment',
  attributes: [],
  required: true,
  include: [{ model: Enrollment, as: 'enrollment', attributes: [], required: true, where: { company_id } }]
}];

class ReportService {
  async getDayReport({ date, company_id }) {
    if (!date) {
      date = new Date().toISOString().split('T')[0];
    }

    // 1. Fetch all active payment accounts
    const accounts = await PaymentAccount.findAll({
      where: { company_id, is_active: true },
      order: [['id', 'ASC']]
    });

    // Removed legacy cashAccount fallback logic

    const reportRows = [];
    const totals = {
      opening_balance: 0,
      total_receipts: 0,
      total_payments: 0,
      closing_balance: 0
    };

    for (const account of accounts) {
      let priorReceipts = 0;
      let priorPayments = 0;
      let todayReceipts = 0;
      let todayPayments = 0;

      // Helper for SUM queries
      const getSum = async (Model, amountCol, whereClause, include = []) => {
        if (!Model || typeof Model.sum !== 'function') return 0;
        const result = await Model.sum(amountCol, { where: whereClause, include });
        return result || 0;
      };

      // 1. Member Receipts (CustomerPayment): verified only; cancelled (3) and pending (0) aren't in any account.
      // UPI
      if (account.account_type === 'UPI') {
        priorReceipts += await getSum(CustomerPayment, 'upi_amount', { upi_account_id: account.id, payment_date: { [Op.lt]: date }, payment_status: 1 });
        todayReceipts += await getSum(CustomerPayment, 'upi_amount', { upi_account_id: account.id, payment_date: date, payment_status: 1 });
      }
      // Bank
      if (account.account_type === 'BANK') {
        priorReceipts += await getSum(CustomerPayment, 'bank_amount', { bank_account_id: account.id, payment_date: { [Op.lt]: date }, payment_status: 1 });
        todayReceipts += await getSum(CustomerPayment, 'bank_amount', { bank_account_id: account.id, payment_date: date, payment_status: 1 });
      }
      // Cash
      if (account.account_type === 'CASH') {
        const cashWherePrior = {
          payment_date: { [Op.lt]: date },
          payment_status: 1,
          cash_account_id: account.id
        };
        const cashWhereToday = {
          payment_date: date,
          payment_status: 1,
          cash_account_id: account.id
        };
        priorReceipts += await getSum(CustomerPayment, 'cash_amount', cashWherePrior, companyPaymentInclude(company_id));
        todayReceipts += await getSum(CustomerPayment, 'cash_amount', cashWhereToday, companyPaymentInclude(company_id));
      }

      // Member Advances
      priorReceipts += await getSum(MemberAdvance, 'amount', { account_id: account.id, date: { [Op.lt]: date }, company_id });
      todayReceipts += await getSum(MemberAdvance, 'amount', { account_id: account.id, date: date, company_id });
      // Unused advance refunded at the office leaves the account it was paid from.
      priorPayments += await getSum(AdvanceRefund, 'amount', { account_id: account.id, refund_date: { [Op.lt]: date }, company_id });
      todayPayments += await getSum(AdvanceRefund, 'amount', { account_id: account.id, refund_date: date, company_id });

      // 2. Accounting Vouchers
      // We must join AccountingVoucherLine to sum the line amounts.
      // Receipts: CR, BD
      const priorVoucherReceipts = await AccountingVoucherLine.sum('amount', {
        include: [{ model: AccountingVoucher, as: 'voucher', attributes: [], required: true, where: { account_id: account.id, transaction_date: { [Op.lt]: date }, voucher_type: { [Op.in]: ['CR', 'BD'] } } }]
      }) || 0;
      priorReceipts += priorVoucherReceipts;

      const todayVoucherReceipts = await AccountingVoucherLine.sum('amount', {
        include: [{ model: AccountingVoucher, as: 'voucher', attributes: [], required: true, where: { account_id: account.id, transaction_date: date, voucher_type: { [Op.in]: ['CR', 'BD'] } } }]
      }) || 0;
      todayReceipts += todayVoucherReceipts;

      // Payments: CP, BP
      const priorVoucherPayments = await AccountingVoucherLine.sum('amount', {
        include: [{ model: AccountingVoucher, as: 'voucher', attributes: [], required: true, where: { account_id: account.id, transaction_date: { [Op.lt]: date }, voucher_type: { [Op.in]: ['CP', 'BP'] } } }]
      }) || 0;
      priorPayments += priorVoucherPayments;

      const todayVoucherPayments = await AccountingVoucherLine.sum('amount', {
        include: [{ model: AccountingVoucher, as: 'voucher', attributes: [], required: true, where: { account_id: account.id, transaction_date: date, voucher_type: { [Op.in]: ['CP', 'BP'] } } }]
      }) || 0;
      todayPayments += todayVoucherPayments;

      // Bank Deposits of office cash leave the Cash account they came from.
      priorPayments += await getSum(AccountingVoucher, 'total_amount', { source_account_id: account.id, voucher_type: 'BD', transaction_date: { [Op.lt]: date } });
      todayPayments += await getSum(AccountingVoucher, 'total_amount', { source_account_id: account.id, voucher_type: 'BD', transaction_date: date });

      // 3. Self Transfers
      priorReceipts += await getSum(SelfTransfer, 'amount', { to_account_id: account.id, date: { [Op.lt]: date } });
      todayReceipts += await getSum(SelfTransfer, 'amount', { to_account_id: account.id, date: date });

      priorPayments += await getSum(SelfTransfer, 'amount', { from_account_id: account.id, date: { [Op.lt]: date } });
      todayPayments += await getSum(SelfTransfer, 'amount', { from_account_id: account.id, date: date });

      // 4. Borrow / Repay
      priorReceipts += await getSum(BorrowRepay, 'amount', { account_id: account.id, type: 'BORROW', date: { [Op.lt]: date } });
      todayReceipts += await getSum(BorrowRepay, 'amount', { account_id: account.id, type: 'BORROW', date: date });

      priorPayments += await getSum(BorrowRepay, 'amount', { account_id: account.id, type: 'REPAY', date: { [Op.lt]: date } });
      todayPayments += await getSum(BorrowRepay, 'amount', { account_id: account.id, type: 'REPAY', date: date });

      // 5. Outgoing Payments
      priorPayments += await getSum(OutgoingPayment, 'amount', { account_id: account.id, date: { [Op.lt]: date } });
      todayPayments += await getSum(OutgoingPayment, 'amount', { account_id: account.id, date: date });

      // 5b. Prize Payments (Types 1 and 2)
      priorPayments += await getSum(PrizePayment, 'amount', { account_id: account.id, payment_date: { [Op.lt]: date }, payment_type: { [Op.in]: [1, 2] }, is_deleted: 0 });
      todayPayments += await getSum(PrizePayment, 'amount', { account_id: account.id, payment_date: date, payment_type: { [Op.in]: [1, 2] }, is_deleted: 0 });

      // 5c. Agent Commissions
      priorPayments += await getSum(HistoryBusinessAgent, 'paid_amount', { account_id: account.id, paid_date: { [Op.lt]: date }, is_deleted_status: 0 });
      todayPayments += await getSum(HistoryBusinessAgent, 'paid_amount', { account_id: account.id, paid_date: date, is_deleted_status: 0 });

      // 6. Expenditures
      priorPayments += await getSum(Expenditure, 'amount', { account_id: account.id, date: { [Op.lt]: date } });
      todayPayments += await getSum(Expenditure, 'amount', { account_id: account.id, date: date });

      // Calculate Option A Balances
      const initialOpeningBalance = parseFloat(account.opening_balance || 0);
      const computedOpeningBalance = initialOpeningBalance + priorReceipts - priorPayments;
      const closingBalance = computedOpeningBalance + todayReceipts - todayPayments;

      reportRows.push({
        account_id: account.id,
        account_name: account.name,
        account_type: account.account_type,
        opening_balance: computedOpeningBalance,
        total_receipts: todayReceipts,
        total_payments: todayPayments,
        closing_balance: closingBalance
      });

      // Accumulate totals
      totals.opening_balance += computedOpeningBalance;
      totals.total_receipts += todayReceipts;
      totals.total_payments += todayPayments;
      totals.closing_balance += closingBalance;
    }

    return {
      date,
      rows: reportRows,
      totals
    };
  }

  async getCbInflowReport({ from_date, to_date, agent_id, company_id }) {
    if (!from_date) from_date = new Date().toISOString().split('T')[0];
    if (!to_date) to_date = new Date().toISOString().split('T')[0];

    const whereClause = {
      payment_date: {
        [Op.between]: [from_date, to_date]
      }
    };

    const payments = await CustomerPayment.findAll({
      where: whereClause,
      include: [
        ...companyPaymentInclude(company_id),
        {
          model: CollectionAgentAmount,
          as: 'collection_submission',
          include: [
            {
              model: Member,
              as: 'collection_agent',
              attributes: ['id', 'name']
            }
          ]
        }
      ]
    });

    const agentMap = {};
    const summary = {
      cash_total: 0,
      upi_total: 0,
      bank_total: 0,
      grand_total: 0
    };

    for (const p of payments) {
      let currentAgentId = null;
      let currentAgentName = 'Office / Direct';

      if (p.payment_mode === 6 || p.payment_mode === 7 || p.payment_mode === 8) continue;

      if (p.collection_submission && p.collection_submission.collection_agent) {
        const agent = p.collection_submission.collection_agent;
        currentAgentId = agent.id;
        currentAgentName = agent.name;
      }

      if (agent_id === 'direct') {
        // Office / Direct: only rows with no collection agent.
        if (currentAgentId !== null) continue;
      } else if (agent_id && agent_id !== 'all' && currentAgentId !== parseInt(agent_id, 10)) {
        continue; // filter by agent
      }

      const key = currentAgentId || 'direct';

      if (!agentMap[key]) {
        agentMap[key] = {
          agent_id: currentAgentId,
          agent_name: currentAgentName,
          cash_total: 0,
          upi_total: 0,
          bank_total: 0,
          grand_total: 0
        };
      }

      const cash = parseFloat(p.cash_amount || 0);
      const upi = parseFloat(p.upi_amount || 0);
      const bank = parseFloat(p.bank_amount || 0);
      const total = cash + upi + bank;

      agentMap[key].cash_total += cash;
      agentMap[key].upi_total += upi;
      agentMap[key].bank_total += bank;
      agentMap[key].grand_total += total;

      summary.cash_total += cash;
      summary.upi_total += upi;
      summary.bank_total += bank;
      summary.grand_total += total;
    }

    const advances = (MemberAdvance && typeof MemberAdvance.findAll === 'function') ? await MemberAdvance.findAll({
      where: { date: { [Op.between]: [from_date, to_date] }, company_id },
      include: [{
        model: CollectionAgentAmount,
        as: 'collection_submission',
        include: [{ model: Member, as: 'collection_agent', attributes: ['id', 'name'] }]
      }]
    }) : [];
    
    for (const adv of advances) {
      let currentAgentId = null;
      let currentAgentName = 'Office / Direct';
      if (adv.collection_submission && adv.collection_submission.collection_agent) {
        const agent = adv.collection_submission.collection_agent;
        currentAgentId = agent.id;
        currentAgentName = agent.name;
      }
      if (agent_id === 'direct' && currentAgentId !== null) continue;
      if (agent_id && agent_id !== 'all' && currentAgentId !== parseInt(agent_id, 10)) continue;
      
      const key = currentAgentId || 'direct';
      if (!agentMap[key]) {
        agentMap[key] = { agent_id: currentAgentId, agent_name: currentAgentName, cash_total: 0, upi_total: 0, bank_total: 0, grand_total: 0 };
      }
      
      const amt = parseFloat(adv.amount || 0);
      let cash = 0, upi = 0, bank = 0;
      if (adv.payment_type === 1) cash = amt;
      else if (adv.payment_type === 2) upi = amt;
      else if (adv.payment_type === 4) bank = amt;
      else cash = amt;

      agentMap[key].cash_total += cash;
      agentMap[key].upi_total += upi;
      agentMap[key].bank_total += bank;
      agentMap[key].grand_total += amt;
      summary.cash_total += cash;
      summary.upi_total += upi;
      summary.bank_total += bank;
      summary.grand_total += amt;
    }

    const rows = Object.values(agentMap).sort((a, b) => a.agent_name.localeCompare(b.agent_name));

    return {
      from_date,
      to_date,
      rows,
      summary
    };
  }

  _validateDateRange(from_date, to_date) {
    const from = new Date(from_date);
    const to = new Date(to_date);
    const diffTime = Math.abs(to - from);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays > 31) {
      throw new Error('Date range cannot exceed 31 days.');
    }
  }

  async getAccountBookReport({ account_id, from_date, to_date, company_id }) {
    if (!account_id) throw new Error('account_id is required');
    if (!from_date) from_date = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
    if (!to_date) to_date = new Date().toISOString().split('T')[0];
    
    this._validateDateRange(from_date, to_date);

    const account = await PaymentAccount.findOne({ where: { id: account_id, company_id } });
    if (!account) throw new Error('Account not found');

    // 1. Calculate opening balance as of from_date
    let priorReceipts = 0;
    let priorPayments = 0;

    const getSum = async (Model, amountCol, whereClause, include = []) => {
      const result = await Model.sum(amountCol, { where: whereClause, include });
      return result || 0;
    };

    // CustomerPayment (Receipts)
    if (account.account_type === 'UPI') {
      priorReceipts += await getSum(CustomerPayment, 'upi_amount', { upi_account_id: account.id, payment_date: { [Op.lt]: from_date }, payment_status: 1 });
    } else if (account.account_type === 'BANK') {
      priorReceipts += await getSum(CustomerPayment, 'bank_amount', { bank_account_id: account.id, payment_date: { [Op.lt]: from_date }, payment_status: 1 });
    } else if (account.account_type === 'CASH') {
      priorReceipts += await getSum(CustomerPayment, 'cash_amount', {
        payment_date: { [Op.lt]: from_date },
        payment_status: 1,
        cash_account_id: account.id
      }, companyPaymentInclude(company_id));
    }

    // Member Advances (Prior)
    priorReceipts += await getSum(MemberAdvance, 'amount', { account_id: account.id, date: { [Op.lt]: from_date }, company_id });
    priorPayments += await getSum(AdvanceRefund, 'amount', { account_id: account.id, refund_date: { [Op.lt]: from_date }, company_id });

    // AccountingVouchers
    priorReceipts += await AccountingVoucherLine.sum('amount', {
      include: [{ model: AccountingVoucher, as: 'voucher', attributes: [], required: true, where: { account_id: account.id, transaction_date: { [Op.lt]: from_date }, voucher_type: { [Op.in]: ['CR', 'BD'] } } }]
    }) || 0;
    priorPayments += await AccountingVoucherLine.sum('amount', {
      include: [{ model: AccountingVoucher, as: 'voucher', attributes: [], required: true, where: { account_id: account.id, transaction_date: { [Op.lt]: from_date }, voucher_type: { [Op.in]: ['CP', 'BP'] } } }]
    }) || 0;
    // Bank Deposits of office cash leave the Cash account they came from.
    priorPayments += await getSum(AccountingVoucher, 'total_amount', { source_account_id: account.id, voucher_type: 'BD', transaction_date: { [Op.lt]: from_date } });

    // Self Transfers
    priorReceipts += await getSum(SelfTransfer, 'amount', { to_account_id: account.id, date: { [Op.lt]: from_date } });
    priorPayments += await getSum(SelfTransfer, 'amount', { from_account_id: account.id, date: { [Op.lt]: from_date } });

    // Borrow Repay
    priorReceipts += await getSum(BorrowRepay, 'amount', { account_id: account.id, type: 'BORROW', date: { [Op.lt]: from_date } });
    priorPayments += await getSum(BorrowRepay, 'amount', { account_id: account.id, type: 'REPAY', date: { [Op.lt]: from_date } });

    // Outgoing Payments & Expenditures
    priorPayments += await getSum(OutgoingPayment, 'amount', { account_id: account.id, date: { [Op.lt]: from_date } });
    priorPayments += await getSum(PrizePayment, 'amount', { account_id: account.id, payment_date: { [Op.lt]: from_date }, payment_type: { [Op.in]: [1, 2] }, is_deleted: 0 });
    priorPayments += await getSum(HistoryBusinessAgent, 'paid_amount', { account_id: account.id, paid_date: { [Op.lt]: from_date }, is_deleted_status: 0 });
    priorPayments += await getSum(Expenditure, 'amount', { account_id: account.id, date: { [Op.lt]: from_date } });

    const opening_balance = parseFloat(account.opening_balance || 0) + priorReceipts - priorPayments;

    // 2. Fetch transactions within range
    const rangeWhere = { [Op.between]: [from_date, to_date] };
    const transactions = [];

    // CustomerPayments
    if (account.account_type === 'UPI') {
      const pmts = await CustomerPayment.findAll({ where: { upi_account_id: account.id, payment_date: rangeWhere, payment_status: 1 } });
      pmts.forEach(p => { if (p.upi_amount > 0) transactions.push({ date: p.payment_date, type: 'Collection', particular: `Receipt - UPI`, debit: 0, credit: p.upi_amount }); });
    } else if (account.account_type === 'BANK') {
      const pmts = await CustomerPayment.findAll({ where: { bank_account_id: account.id, payment_date: rangeWhere, payment_status: 1 } });
      pmts.forEach(p => { if (p.bank_amount > 0) transactions.push({ date: p.payment_date, type: 'Collection', particular: `Receipt - Bank`, debit: 0, credit: p.bank_amount }); });
    } else if (account.account_type === 'CASH') {
      const pmts = await CustomerPayment.findAll({
        where: {
          payment_date: rangeWhere,
          payment_status: 1,
          cash_account_id: account.id
        },
        include: companyPaymentInclude(company_id)
      });
      pmts.forEach(p => { if (p.cash_amount > 0) transactions.push({ date: p.payment_date, type: 'Collection', particular: `Receipt - Cash`, debit: 0, credit: p.cash_amount }); });
    }

    // Member Advances
    const advs = (MemberAdvance && typeof MemberAdvance.findAll === 'function')
      ? await MemberAdvance.findAll({ where: { account_id: account.id, date: rangeWhere, company_id } })
      : [];
    advs.forEach(a => transactions.push({ date: a.date, type: 'Advance', particular: a.receipt_number ? `Advance at office (${a.receipt_number})` : 'Advance from Collection', debit: 0, credit: a.amount }));
    const refunds = await AdvanceRefund.findAll({ where: { account_id: account.id, refund_date: rangeWhere, company_id } });
    refunds.forEach(r => transactions.push({ date: r.refund_date, type: 'Advance refund', particular: r.reason, debit: r.amount, credit: 0 }));

    // Accounting Vouchers
    const avLines = await AccountingVoucherLine.findAll({
      include: [{ model: AccountingVoucher, as: 'voucher', where: { account_id: account.id, transaction_date: rangeWhere } }]
    });
    avLines.forEach(l => {
      const isReceipt = ['CR', 'BD'].includes(l.voucher.voucher_type);
      transactions.push({
        date: l.voucher.transaction_date,
        type: `Voucher (${l.voucher.voucher_number})`,
        particular: l.narration || 'Journal Entry',
        debit: isReceipt ? 0 : l.amount,
        credit: isReceipt ? l.amount : 0
      });
    });
    const cashDeposits = await AccountingVoucher.findAll({ where: { source_account_id: account.id, voucher_type: 'BD', transaction_date: rangeWhere } });
    cashDeposits.forEach((v) => transactions.push({ date: v.transaction_date, type: `Voucher (${v.voucher_number})`, particular: 'Cash deposited to bank', debit: v.total_amount, credit: 0 }));

    // Self Transfers
    const stIn = await SelfTransfer.findAll({ where: { to_account_id: account.id, date: rangeWhere } });
    stIn.forEach(t => transactions.push({ date: t.date, type: 'Transfer In', particular: t.narration || 'Self Transfer', debit: 0, credit: t.amount }));
    const stOut = await SelfTransfer.findAll({ where: { from_account_id: account.id, date: rangeWhere } });
    stOut.forEach(t => transactions.push({ date: t.date, type: 'Transfer Out', particular: t.narration || 'Self Transfer', debit: t.amount, credit: 0 }));

    // Borrow Repay
    const brs = await BorrowRepay.findAll({ where: { account_id: account.id, date: rangeWhere } });
    brs.forEach(b => {
      const name = b.party_name || '';
      if (b.type === 'BORROW') transactions.push({ date: b.date, type: 'Borrow', particular: `${name} ${b.narration ? '- '+b.narration : ''}`, debit: 0, credit: b.amount });
      else transactions.push({ date: b.date, type: 'Repay', particular: `${name} ${b.narration ? '- '+b.narration : ''}`, debit: b.amount, credit: 0 });
    });

    // Outgoing Payments
    const ops = await OutgoingPayment.findAll({ where: { account_id: account.id, date: rangeWhere } });
    ops.forEach(o => transactions.push({ date: o.date, type: 'Payment', particular: `${o.category} ${o.narration ? '- '+o.narration : ''}`, debit: o.amount, credit: 0 }));

    // Prize Payments
    const prizePayments = await PrizePayment.findAll({
      where: { account_id: account.id, payment_date: rangeWhere, payment_type: { [Op.in]: [1, 2] }, is_deleted: 0 },
      include: [
        { model: ChitsGroup, as: 'group', attributes: ['group_name'] },
        { model: Enrollment, as: 'enrollment', attributes: ['group_position_number'] },
        { model: Member, as: 'member', attributes: ['name'] }
      ]
    });
    prizePayments.forEach(p => {
      const typeLabel = p.payment_type === 1 ? 'Bid payment' : 'Bid advance';
      const mName = p.member ? p.member.name : '';
      const gName = p.group ? p.group.group_name : '';
      const tNum = p.enrollment ? p.enrollment.group_position_number : '';
      transactions.push({ date: p.payment_date, type: 'Payment', particular: `${typeLabel} – ${mName}, ${gName} / ${tNum}`, debit: p.amount, credit: 0 });
    });

    // Agent Commissions
    const agentPayouts = await HistoryBusinessAgent.findAll({
      where: { account_id: account.id, paid_date: rangeWhere, is_deleted_status: 0 },
      include: [
        { 
          model: ConfigureBusinessAgentCommission, 
          as: 'configure_business_agent',
          include: [{ model: Member, as: 'business_agent', attributes: ['name'] }]
        }
      ]
    });
    agentPayouts.forEach(p => {
      const agentName = p.configure_business_agent?.business_agent?.name || 'Agent';
      transactions.push({ date: p.paid_date, type: 'Payment', particular: `Agent commission – ${agentName}`, debit: p.paid_amount, credit: 0 });
    });

    // Expenditures
    const exps = await Expenditure.findAll({ where: { account_id: account.id, date: rangeWhere } });
    exps.forEach(e => transactions.push({ date: e.date, type: 'Expenditure', particular: `${e.category} ${e.narration ? '- '+e.narration : ''}`, debit: e.amount, credit: 0 }));

    // Sort chronologically and compute running balance
    transactions.sort((a, b) => new Date(a.date) - new Date(b.date));
    
    let currentBal = opening_balance;
    const rows = transactions.map(t => {
      currentBal = currentBal + parseFloat(t.credit || 0) - parseFloat(t.debit || 0);
      return { ...t, running_balance: currentBal };
    });

    return {
      from_date,
      to_date,
      account_id: account.id,
      account_name: account.name,
      opening_balance,
      closing_balance: currentBal,
      rows
    };
  }

  async getDayBookReport({ from_date, to_date, company_id }) {
    if (!from_date) from_date = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
    if (!to_date) to_date = new Date().toISOString().split('T')[0];
    
    this._validateDateRange(from_date, to_date);

    const accounts = await PaymentAccount.findAll({ where: { company_id }, order: [['id', 'ASC']] });
    const accMap = {};
    accounts.forEach(a => { accMap[a.id] = a.name; });
    const accountIds = accounts.map(a => a.id);
    const primaryCash = accounts.find(a => a.account_type === 'CASH' && a.is_active);
    const cashAccName = primaryCash ? primaryCash.name : 'Cash';

    const rangeWhere = { [Op.between]: [from_date, to_date] };
    const inCompanyAccounts = { [Op.in]: accountIds };
    const transactions = [];

    // CustomerPayments
    const pmts = await CustomerPayment.findAll({ where: { payment_date: rangeWhere, payment_status: 1 }, include: companyPaymentInclude(company_id) });
    pmts.forEach(p => {
      if (p.cash_amount > 0) transactions.push({ date: p.payment_date, type: 'Collection', particular: 'Receipt - Cash', account_name: p.cash_account_id ? (accMap[p.cash_account_id] || cashAccName) : cashAccName, amount: p.cash_amount, debit_credit_flag: 'CREDIT' });
      if (p.upi_amount > 0) transactions.push({ date: p.payment_date, type: 'Collection', particular: 'Receipt - UPI', account_name: accMap[p.upi_account_id] || 'UPI', amount: p.upi_amount, debit_credit_flag: 'CREDIT' });
      if (p.bank_amount > 0) transactions.push({ date: p.payment_date, type: 'Collection', particular: 'Receipt - Bank', account_name: accMap[p.bank_account_id] || 'Bank', amount: p.bank_amount, debit_credit_flag: 'CREDIT' });
    });

    // Member Advances
    const advs = (MemberAdvance && typeof MemberAdvance.findAll === 'function')
      ? await MemberAdvance.findAll({ where: { date: rangeWhere, company_id } })
      : [];
    advs.forEach(a => {
      let typeStr = 'Cash';
      if (a.payment_type === 2) typeStr = 'UPI';
      if (a.payment_type === 4) typeStr = 'Bank';
      transactions.push({ date: a.date, type: 'Advance', particular: `Advance - ${typeStr}`, account_name: accMap[a.account_id] || 'Account', amount: a.amount, debit_credit_flag: 'CREDIT' });
    });
    const refunds = await AdvanceRefund.findAll({ where: { refund_date: rangeWhere, company_id } });
    refunds.forEach(r => transactions.push({ date: r.refund_date, type: 'Advance refund', particular: r.reason, account_name: accMap[r.account_id] || 'Account', amount: r.amount, debit_credit_flag: 'DEBIT' }));

    // Accounting Vouchers
    const avLines = await AccountingVoucherLine.findAll({
      include: [{ model: AccountingVoucher, as: 'voucher', where: { transaction_date: rangeWhere, account_id: inCompanyAccounts } }]
    });
    avLines.forEach(l => {
      const isReceipt = ['CR', 'BD'].includes(l.voucher.voucher_type);
      transactions.push({
        date: l.voucher.transaction_date,
        type: `Voucher (${l.voucher.voucher_number})`,
        particular: l.narration || 'Journal Entry',
        account_name: accMap[l.voucher.account_id] || 'Account',
        amount: l.amount,
        debit_credit_flag: isReceipt ? 'CREDIT' : 'DEBIT'
      });
    });
    const cashDeposits = await AccountingVoucher.findAll({ where: { source_account_id: inCompanyAccounts, voucher_type: 'BD', transaction_date: rangeWhere } });
    cashDeposits.forEach((v) => transactions.push({ date: v.transaction_date, type: `Voucher (${v.voucher_number})`, particular: 'Cash deposited to bank', account_name: accMap[v.source_account_id] || 'Account', amount: v.total_amount, debit_credit_flag: 'DEBIT' }));

    // Self Transfers
    const sts = await SelfTransfer.findAll({ where: { date: rangeWhere, from_account_id: inCompanyAccounts } });
    sts.forEach(t => {
      transactions.push({ date: t.date, type: 'Transfer Out', particular: t.narration || 'Self Transfer', account_name: accMap[t.from_account_id] || 'Account', amount: t.amount, debit_credit_flag: 'DEBIT' });
      transactions.push({ date: t.date, type: 'Transfer In', particular: t.narration || 'Self Transfer', account_name: accMap[t.to_account_id] || 'Account', amount: t.amount, debit_credit_flag: 'CREDIT' });
    });

    // Borrow Repay
    const brs = await BorrowRepay.findAll({ where: { date: rangeWhere, account_id: inCompanyAccounts } });
    brs.forEach(b => {
      const name = b.party_name || '';
      const isBorrow = b.type === 'BORROW';
      transactions.push({
        date: b.date, type: isBorrow ? 'Borrow' : 'Repay',
        particular: `${name} ${b.narration ? '- '+b.narration : ''}`,
        account_name: accMap[b.account_id] || 'Account',
        amount: b.amount,
        debit_credit_flag: isBorrow ? 'CREDIT' : 'DEBIT'
      });
    });

    // Outgoing Payments
    const ops = await OutgoingPayment.findAll({ where: { date: rangeWhere, account_id: inCompanyAccounts } });
    ops.forEach(o => transactions.push({ date: o.date, type: 'Payment', particular: `${o.category} ${o.narration ? '- '+o.narration : ''}`, account_name: accMap[o.account_id] || 'Account', amount: o.amount, debit_credit_flag: 'DEBIT' }));

    // Prize Payments
    const prizePaymentsDb = await PrizePayment.findAll({
      where: { payment_date: rangeWhere, account_id: inCompanyAccounts, payment_type: { [Op.in]: [1, 2] }, is_deleted: 0 },
      include: [
        { model: ChitsGroup, as: 'group', attributes: ['group_name'] },
        { model: Enrollment, as: 'enrollment', attributes: ['group_position_number'] },
        { model: Member, as: 'member', attributes: ['name'] }
      ]
    });
    prizePaymentsDb.forEach(p => {
      const typeLabel = p.payment_type === 1 ? 'Bid payment' : 'Bid advance';
      const mName = p.member ? p.member.name : '';
      const gName = p.group ? p.group.group_name : '';
      const tNum = p.enrollment ? p.enrollment.group_position_number : '';
      transactions.push({ date: p.payment_date, type: 'Payment', particular: `${typeLabel} – ${mName}, ${gName} / ${tNum}`, account_name: accMap[p.account_id] || 'Account', amount: p.amount, debit_credit_flag: 'DEBIT' });
    });

    // Agent Commissions
    const agentPayoutsDb = await HistoryBusinessAgent.findAll({
      where: { paid_date: rangeWhere, account_id: inCompanyAccounts, is_deleted_status: 0 },
      include: [
        { 
          model: ConfigureBusinessAgentCommission, 
          as: 'configure_business_agent',
          include: [{ model: Member, as: 'business_agent', attributes: ['name'] }]
        }
      ]
    });
    agentPayoutsDb.forEach(p => {
      const agentName = p.configure_business_agent?.business_agent?.name || 'Agent';
      transactions.push({ date: p.paid_date, type: 'Payment', particular: `Agent commission – ${agentName}`, account_name: accMap[p.account_id] || 'Account', amount: p.paid_amount, debit_credit_flag: 'DEBIT' });
    });

    // Expenditures
    const exps = await Expenditure.findAll({ where: { date: rangeWhere, account_id: inCompanyAccounts } });
    exps.forEach(e => transactions.push({ date: e.date, type: 'Expenditure', particular: `${e.category} ${e.narration ? '- '+e.narration : ''}`, account_name: accMap[e.account_id] || 'Account', amount: e.amount, debit_credit_flag: 'DEBIT' }));

    // Sort chronologically
    transactions.sort((a, b) => new Date(a.date) - new Date(b.date));

    return {
      from_date,
      to_date,
      rows: transactions
    };
  }

  /**
   * Agent float — money collected by agents that the office has not received yet.
   *
   * A submission is money the member has already handed over, so the company owns
   * it from the collection date, but it only reaches a payment account when the
   * office verifies it (decision D1). Between those two moments it sits with the
   * agent and appears nowhere else in the books. This report is that gap.
   *
   * Cash is physically with the agent; UPI/cheque/bank collections are in transit
   * to a company account, so they are reported separately — the operational risk
   * is different. Ageing is measured from the collection date.
   */
  async getAgentFloatReport({ as_on_date, agent_id, company_id }) {
    const asOn = as_on_date || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const endOfDay = new Date(`${asOn}T23:59:59.999+05:30`);

    const submissions = await CollectionAgentAmount.findAll({
      // 0 and 1 are both "submitted, not yet verified"; 2 verified, 3 rejected.
      where: {
        status: { [Op.in]: [0, 1] },
        createdAt: { [Op.lte]: endOfDay },
        ...(agent_id && { collection_agent_id: agent_id }),
      },
      include: [
        { model: Member, as: 'collection_agent', attributes: ['id', 'name'], where: { company_id }, required: true },
        { model: Member, as: 'member', attributes: ['id', 'name'], required: false },
      ],
      order: [['createdAt', 'ASC']],
    });

    const dayMs = 24 * 60 * 60 * 1000;
    const asOnEnd = endOfDay.getTime();
    const agents = new Map();
    const summary = { cash_total: 0, in_transit_total: 0, grand_total: 0, submission_count: 0, agent_count: 0, oldest_days: 0 };

    for (const sub of submissions) {
      const agent = sub.collection_agent;
      const amount = parseFloat(sub.received_amount || 0);
      if (!amount) continue;

      const collectedAt = sub.paid_date || sub.createdAt;
      const ageDays = Math.max(0, Math.floor((asOnEnd - new Date(collectedAt).getTime()) / dayMs));
      const isCash = sub.payment_type === 1;

      if (!agents.has(agent.id)) {
        agents.set(agent.id, {
          agent_id: agent.id,
          agent_name: agent.name,
          cash_amount: 0,
          in_transit_amount: 0,
          total_amount: 0,
          submission_count: 0,
          oldest_days: 0,
          items: [],
        });
      }
      const row = agents.get(agent.id);
      if (isCash) { row.cash_amount += amount; summary.cash_total += amount; }
      else { row.in_transit_amount += amount; summary.in_transit_total += amount; }
      row.total_amount += amount;
      row.submission_count += 1;
      row.oldest_days = Math.max(row.oldest_days, ageDays);
      row.items.push({
        id: sub.id,
        collection_id: sub.id ? `COL${String(sub.id).substring(0, 8).toUpperCase()}` : null,
        member_name: sub.member ? sub.member.name : 'Unknown',
        amount,
        payment_type: sub.payment_type,
        is_cash: isCash,
        collected_on: collectedAt,
        age_days: ageDays,
      });

      summary.grand_total += amount;
      summary.submission_count += 1;
      summary.oldest_days = Math.max(summary.oldest_days, ageDays);
    }

    const round2 = (n) => parseFloat(Number(n).toFixed(2));
    const rows = [...agents.values()]
      .map((r) => ({
        ...r,
        cash_amount: round2(r.cash_amount),
        in_transit_amount: round2(r.in_transit_amount),
        total_amount: round2(r.total_amount),
      }))
      .sort((a, b) => b.total_amount - a.total_amount);

    summary.agent_count = rows.length;
    summary.cash_total = round2(summary.cash_total);
    summary.in_transit_total = round2(summary.in_transit_total);
    summary.grand_total = round2(summary.grand_total);

    return { as_on_date: asOn, summary, rows };
  }

  /**
   * Outstanding (dues) as on a date, bucketed by whatever the caller asks for.
   * One engine behind every "… wise outstanding" report: what a member owes is
   * the payable amount of their due installments minus what has been verified
   * against them. Buckets differ; the money never does.
   */
  async getOutstandingReport({ as_on_date, group_by = 'group', group_id, agent_id, area_id, route_id, group_status = 1, subscriber_type = 'ALL', collection_agent_id, business_agent_id, last_auction = 'yes', installments_range, company_id }) {
    const asOn = as_on_date || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const round2 = (n) => parseFloat(Number(n).toFixed(2));

    const enrollmentWhere = { company_id, delete_status: 0 };
    if (group_id) enrollmentWhere.group_id = group_id;
    if (area_id) enrollmentWhere.area_id = area_id;
    if (agent_id) {
      enrollmentWhere[Op.or] = [{ collection_agent_id: agent_id }, { business_agent_id: agent_id }];
    }
    if (collection_agent_id) enrollmentWhere.collection_agent_id = collection_agent_id;
    if (business_agent_id) enrollmentWhere.business_agent_id = business_agent_id;

    let groupStatusWhere = { chits_group_status: { [Op.in]: [0, 1] } };
    if (String(group_status) === '2') groupStatusWhere = { chits_group_status: 2 };
    else if (String(group_status) === '0') groupStatusWhere = {}; // Both

    const enrollments = await Enrollment.findAll({
      where: enrollmentWhere,
      include: [
        { model: Member, as: 'subscriber', attributes: ['id', 'name', 'member_id', 'mobile_number', 'group_status'] },
        { model: Member, as: 'collection_agent', attributes: ['id', 'name'], required: false },
        { model: Member, as: 'business_agent', attributes: ['id', 'name'], required: false },
        { model: ChitsGroup, as: 'group', attributes: ['id', 'group_name', 'chit_amount', 'no_of_installments', 'commencement_date', 'chit_start_date', 'chit_end_date', 'due_date_number_count'], required: true, where: groupStatusWhere },
        {
          model: Area, as: 'area', attributes: ['id', 'area_name', 'route_id'], required: false,
          include: [{ model: Route, as: 'route', attributes: ['id', 'route_name'], required: false }],
        },
      ],
    });

    const prizedIds = await prizedTicketIds(enrollments);
    const suits = await SuitFileInformation.findAll({ where: { company_id }, attributes: ['group_id', 'subscriber_id'] });
    const suitFiled = new Set(suits.map((s) => s.group_id + ':' + s.subscriber_id));

    let scoped = (route_id
      ? enrollments.filter((e) => e.area && String(e.area.route_id) === String(route_id))
      : enrollments).filter((e) => {
        if (!e.subscriber || e.subscriber.group_status === 1) return false;
        
        if (subscriber_type === 'ALL') return true;
        
        const key = e.group_id + ':' + e.subscriber_id;
        const isSF = suitFiled.has(key);
        const isPS = prizedIds.has(e.id);
        
        if (subscriber_type === 'SF') return isSF;
        if (isSF) return false; // PS, NPS, PS_NPS all exclude SF
        
        if (subscriber_type === 'PS_NPS') return true;
        if (subscriber_type === 'PS') return isPS;
        if (subscriber_type === 'NPS') return !isPS;
        
        return true;
      });

    if (last_auction === 'yes') {
      const groupIds = [...new Set(scoped.map((e) => e.group_id))];
      if (groupIds.length > 0) {
        const auctions = await Auction.findAll({
          where: {
            group_id: { [Op.in]: groupIds },
            auction_date: { [Op.lte]: asOn },
          },
          attributes: ['group_id'],
        });
        const groupsWithAuction = new Set(auctions.map((a) => a.group_id));
        scoped = scoped.filter((e) => groupsWithAuction.has(e.group_id));
      }
    }

    const empty = { as_on_date: asOn, group_by, summary: { total_outstanding: 0, members_count: 0, buckets_count: 0 }, rows: [] };
    if (scoped.length === 0) return empty;

    const enrollmentIds = scoped.map((e) => e.id);

    const installments = await ChitsInstallment.findAll({
      where: {
        enrollment_id: { [Op.in]: enrollmentIds },
        payable_amount: { [Op.gt]: 0 },
        due_date: { [Op.lte]: asOn },
      },
      order: [['due_date', 'ASC']],
    });
    if (installments.length === 0) return empty;

    const payments = await CustomerPayment.findAll({
      where: { chits_installment_id: { [Op.in]: installments.map((i) => i.id) }, payment_status: 1 },
      attributes: ['chits_installment_id', 'received_amount', 'penalty_paid'],
    });
    const paidByInstallment = {};
    const penaltyPaidByInstallment = {};
    payments.forEach((p) => {
      const k = p.chits_installment_id;
      paidByInstallment[k] = (paidByInstallment[k] || 0) + (parseFloat(p.received_amount) || 0);
      penaltyPaidByInstallment[k] = (penaltyPaidByInstallment[k] || 0) + (parseFloat(p.penalty_paid) || 0);
    });

    // Prized = the ticket has won an auction (a joint ticket is prized whichever holder bid).
    const holderNames = await holderNamesByEnrollment(enrollments.map((e) => e.id));
    // Joint tickets (sheet rows 34 / 37): what each holder still owes. A holder who has paid their whole share
    // is left out, so only the holders who still owe are named, each with their own amount.
    const holderDues = await holderDuesByEnrollment(enrollmentIds, asOn);

    const bucketOf = (e) => {
      const key = e.group_id + ':' + e.subscriber_id;
      switch (group_by) {
        case 'collection_agent':
          return { id: e.collection_agent_id || 'none', label: (e.collection_agent && e.collection_agent.name) || 'No collection agent' };
        case 'business_agent':
          return { id: e.business_agent_id || 'none', label: (e.business_agent && e.business_agent.name) || 'No business agent' };
        case 'area':
          return { id: e.area_id || 'none', label: (e.area && e.area.area_name) || 'No area' };
        case 'route':
          return { id: (e.area && e.area.route_id) || 'none', label: (e.area && e.area.route && e.area.route.route_name) || 'No route' };
        case 'ps_nps':
          return prizedIds.has(e.id) ? { id: 'PS', label: 'Prized (PS)' } : { id: 'NPS', label: 'Not prized (NPS)' };
        case 'suit_file':
          return suitFiled.has(key) ? { id: 'SUIT', label: 'Suit filed' } : { id: 'NOSUIT', label: 'No suit' };
        case 'group':
        default:
          return { id: e.group_id, label: (e.group && e.group.group_name) || 'Unknown chit' };
      }
    };

    const enrollmentById = scoped.reduce((acc, e) => { acc[e.id] = e; return acc; }, {});
    const dueAgg = {};
    const buckets = {};
    const membersSeen = new Set();
    let grandTotal = 0;

    installments.forEach((inst) => {
      const e = enrollmentById[inst.enrollment_id];
      if (!e || !e.subscriber) return;

      const payable = parseFloat(inst.payable_amount) || 0;
      const pending = Math.max(0, payable - (paidByInstallment[inst.id] || 0));
      // Penalty still owed: what the instalment carries, less any penalty already paid on it.
      const penalty = Math.max(0, (parseFloat(inst.penalty_amount) || 0) - (penaltyPaidByInstallment[inst.id] || 0));
      // Instalment status for the Group-wise report (sheet rows 34 / 37): every instalment due by the date counts,
      // paid ones too, so "4/20 Completed, 2 Paid, 2 Pending" can be shown.
      const agg = dueAgg[inst.enrollment_id] || (dueAgg[inst.enrollment_id] = { due: 0, paid: 0, chit: 0, paidAmt: 0 });
      agg.due += 1;
      agg.chit += payable;
      agg.paidAmt += payable - pending;
      if (pending <= 0.005) agg.paid += 1;
      // Include installments whose principal is paid in full when they still carry unpaid penalty (sheet row 90).
      if (pending <= 0.005 && penalty <= 0.005) return;

      const b = bucketOf(e);
      const bk = String(b.id);

      if (!buckets[bk]) {
        buckets[bk] = { bucket_id: b.id, label: b.label, outstanding_amount: 0, penalty_amount: 0, installments_count: 0, membersMap: {} };
      }
      const bucket = buckets[bk];
      bucket.outstanding_amount += pending;
      bucket.penalty_amount += penalty;
      if (pending > 0.005) bucket.installments_count += 1;

      const mk = e.subscriber.id + ':' + e.id;
      const owesJoint = (h) => h.due_amount > 0.005 || h.penalty_amount > 0.005;
      if (!bucket.membersMap[mk]) {
        bucket.membersMap[mk] = {
          enrollment_id: e.id,
          member_id: e.subscriber.id,
          name: (holderDues[e.id] && holderDues[e.id].some(owesJoint))
            ? holderDues[e.id].filter(owesJoint).map((h) => h.name).join(' & ')
            : (holderNames[e.id] || e.subscriber.name),
          ...(holderDues[e.id] ? { holders: holderDues[e.id].filter(owesJoint) } : {}),
          member_code: e.subscriber.member_id,
          mobile_number: e.subscriber.mobile_number,
          group_name: (e.group && e.group.group_name) || '',
          ticket_number: e.group_position_number,
          is_prized: prizedIds.has(e.id),
          collection_agent: (e.collection_agent && e.collection_agent.name) || '',
          business_agent: (e.business_agent && e.business_agent.name) || '',
          area_name: (e.area && e.area.area_name) || '',
          outstanding_amount: 0,
          // Their report splits the month being collected now from everything older.
          current_due: 0,
          previous_due: 0,
          penalty_amount: 0,
          installments_count: 0,
          first_installment_no: null,
          last_installment_no: null,
          oldest_due_date: inst.due_date,
          total_installments: parseInt(e.group && e.group.no_of_installments, 10) || 0,
          chit_start_date: (e.group && (e.group.commencement_date || e.group.chit_start_date)) || null,
          chit_end_date: (e.group && (e.group.chit_end_date
            || lastInstalmentDate(String(e.group.commencement_date || e.group.chit_start_date || '').slice(0, 10), e.group.no_of_installments, e.group.due_date_number_count))) || null,
        };
      }
      const m = bucket.membersMap[mk];
      m.outstanding_amount += pending;
      m.penalty_amount += penalty;
      if (pending > 0.005) {
        m.installments_count += 1;
        // "Current" is the instalment due in the as-on month; everything before it is arrears.
        if (String(inst.due_date).slice(0, 7) === String(asOn).slice(0, 7)) m.current_due += pending;
        else m.previous_due += pending;
        const instNo = parseInt(inst.installment_no, 10);
        if (!Number.isNaN(instNo)) {
          if (m.first_installment_no === null || instNo < m.first_installment_no) m.first_installment_no = instNo;
          if (m.last_installment_no === null || instNo > m.last_installment_no) m.last_installment_no = instNo;
        }
      }

      membersSeen.add(String(e.subscriber.id));
      grandTotal += pending;
    });

    let minInst = null;
    let maxInst = null;
    if (installments_range && typeof installments_range === 'string') {
      const parts = installments_range.split('-').map((s) => parseInt(s.trim(), 10)).filter((n) => !Number.isNaN(n));
      if (parts.length === 1) {
        minInst = parts[0];
        maxInst = parts[0];
      } else if (parts.length >= 2) {
        minInst = Math.min(parts[0], parts[1]);
        maxInst = Math.max(parts[0], parts[1]);
      }
    }

    const rows = Object.values(buckets)
      .map((b) => {
        let membersList = Object.values(b.membersMap);
        if (minInst !== null) {
          membersList = membersList.filter((m) => m.installments_count >= minInst && m.installments_count <= maxInst);
        }
        const bOutstanding = membersList.reduce((sum, m) => sum + m.outstanding_amount, 0);
        const bPenalty = membersList.reduce((sum, m) => sum + m.penalty_amount, 0);
        const bInstCount = membersList.reduce((sum, m) => sum + m.installments_count, 0);

        return {
          bucket_id: b.bucket_id,
          label: b.label,
          outstanding_amount: round2(bOutstanding),
          penalty_amount: round2(bPenalty),
          installments_count: bInstCount,
          members_count: membersList.length,
          members: membersList
            .map((m) => Object.assign({}, m, {
              // Group-wise report columns (sheet rows 34 / 37), all additive.
              installments_due: (dueAgg[m.enrollment_id] || {}).due || 0,
              installments_paid: (dueAgg[m.enrollment_id] || {}).paid || 0,
              installments_pending: ((dueAgg[m.enrollment_id] || {}).due || 0) - ((dueAgg[m.enrollment_id] || {}).paid || 0),
              chit_amount: round2((dueAgg[m.enrollment_id] || {}).chit || 0),
              paid_amount: round2((dueAgg[m.enrollment_id] || {}).paidAmt || 0),
              total_payable: round2(m.outstanding_amount + m.penalty_amount),
              outstanding_amount: round2(m.outstanding_amount),
              current_due: round2(m.current_due),
              previous_due: round2(m.previous_due),
              penalty_amount: round2(m.penalty_amount),
              installments_range:
                m.first_installment_no === null
                  ? ''
                  : (m.first_installment_no === m.last_installment_no
                      ? String(m.first_installment_no)
                      : m.first_installment_no + '-' + m.last_installment_no) + ' (' + m.installments_count + ')',
            }))
            .sort((x, y) => y.outstanding_amount - x.outstanding_amount),
        };
      })
      .filter((b) => b.members_count > 0)
      .sort((a, b) => b.outstanding_amount - a.outstanding_amount);

    const finalMembersCount = new Set();
    let finalGrandTotal = 0;
    rows.forEach((b) => {
      finalGrandTotal += b.outstanding_amount;
      b.members.forEach((m) => finalMembersCount.add(String(m.member_id)));
    });

    return {
      as_on_date: asOn,
      group_by,
      summary: {
        total_outstanding: round2(finalGrandTotal),
        members_count: finalMembersCount.size,
        buckets_count: rows.length,
      },
      rows,
    };
  }

  /**
   * Everything the eleven registrar forms print, for one chit group.
   * The wording lives in the frontend templates (captured verbatim from the
   * client's current filings — docs/STATUTORY_FORM_TEMPLATES.md); this only
   * supplies the values, with each amount in both figures and words because
   * the forms print them side by side.
   */
  async getStatutoryFormContext({ group_id, report_date, charge_amount = 0, company_id }) {
    const { numberToWordsIndian } = require('../utils/numberToWords');
    const asOn = report_date || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const company = await Company.findByPk(company_id, {
      attributes: [
        'id', 'company_name', 'company_address', 'gst_number', 'pan_number',
        'foreman_name', 'foreman_father_name', 'foreman_address', 'cin', 'place',
        'registrar_office_address', 'bank_name',
      ],
    });
    if (!company) throw new Error('Company not found');

    const group = await ChitsGroup.findOne({ where: { id: group_id, company_id, is_deleted_status: 0 } });
    if (!group) throw new Error('Chit group not found');

    // Section 13 certification (Forms I and II): every running chit of this company.
    const running = await ChitsGroup.findAll({
      where: { company_id, is_deleted_status: 0, chits_group_status: 1 },
      attributes: ['id', 'chit_amount'],
    });
    const aggregate = running.reduce((sum, g) => sum + (parseFloat(g.chit_amount) || 0), 0);

    const num = (v) => parseFloat(v) || 0;
    const withWords = (v) => ({ value: num(v), words: numberToWordsIndian(num(v)) });

    const chitAmount = num(group.chit_amount);
    const installments = parseInt(group.no_of_installments, 10) || 0;
    // The old system prints the plain instalment, before dividend or deductions.
    const installmentAmount = num(group.installment_amount) || (installments ? chitAmount / installments : 0);

    return {
      report_date: asOn,
      company: {
        name: company.company_name || '',
        address: company.company_address || '',
        foreman_name: company.foreman_name || '',
        foreman_father_name: company.foreman_father_name || '',
        foreman_address: company.foreman_address || '',
        cin: company.cin || '',
        place: company.place || '',
        registrar_office_address: company.registrar_office_address || '',
        bank_name: company.bank_name || '',
        // Which fields are still blank — the form pages warn before printing.
        missing: ['foreman_name', 'foreman_father_name', 'foreman_address', 'cin', 'place', 'registrar_office_address']
          .filter((f) => !company[f]),
      },
      group: {
        id: group.id,
        name: group.group_name || '',
        chit_amount: withWords(chitAmount),
        installment_amount: withWords(Math.round(installmentAmount)),
        installments,
        installments_words: numberToWordsIndian(installments),
        tickets: installments,
        tickets_words: numberToWordsIndian(installments),
        agreement_number: group.chit_agreement_number || '',
        company_chit_number: group.company_chit_number || '',
        pso_date: group.pso_date || null,
        pso_number: group.pso_number || '',
        commencement_date: getGroupStartDate(group) || null,
        start_date: getGroupStartDate(group) || null,
        end_date: group.chit_end_date || null,
        auction_date: group.auction_date || null,
        status: group.chits_group_status,
        fdr: {
          number: group.fdr_number || '',
          amount: withWords(num(group.fdr_amount)),
          date: group.fdr_date || null,
          maturity_date: group.maturity_date || null,
          maturity_amount: withWords(num(group.fdr_mat_amt)),
          bank_name: group.bank_name || '',
          bank_branch: group.bank_branch || '',
        },
      },
      charge_amount: withWords(charge_amount),
      aggregate_chit_amount: withWords(aggregate),
      running_chits_count: running.length,
    };
  }


  /**
   * The data behind every dues notice (P.R.L, P.R.L.G, U.C.P.L, M.R.C.L,
   * Forman, Legal, Advocate…). One block per defaulting member: who they are,
   * which instalments are unpaid, and the totals block the letters print.
   * Wording lives in the frontend templates — docs/LEGAL_NOTICE_TEMPLATES.md.
   *
   * Nothing here writes. The old system could post incidental charges while
   * "previewing" a notice; ours never does — charges are a separate entry.
   */
  async getNoticeData({
    group_id, ticket_from, ticket_to, notice_date, default_months = 1,
    incidental_charges = 0, company_id,
  }) {
    const asOn = notice_date || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const round2 = (n) => parseFloat(Number(n).toFixed(2));

    const company = await Company.findByPk(company_id, {
      attributes: ['company_name', 'company_address', 'notice_charges'],
    });

    const where = { company_id, delete_status: 0 };
    if (group_id) where.group_id = group_id;

    const enrollments = await Enrollment.findAll({
      where,
      include: [
        {
          model: Member, as: 'subscriber',
          attributes: ['id', 'name', 'member_id', 'mobile_number', 'parental_name',
            'address_info_street_name', 'address_info_city_id'],
        },
        { model: ChitsGroup, as: 'group', attributes: ['id', 'group_name', 'chit_amount', 'no_of_installments', 'pso_number'], required: true },
      ],
    });

    const inRange = enrollments.filter((e) => {
      const t = parseInt(e.group_position_number, 10);
      if (Number.isNaN(t)) return false;
      if (ticket_from != null && ticket_from !== '' && t < parseInt(ticket_from, 10)) return false;
      if (ticket_to != null && ticket_to !== '' && t > parseInt(ticket_to, 10)) return false;
      return true;
    });
    if (inRange.length === 0) return { notice_date: asOn, company: { name: '', address: '' }, count: 0, rows: [] };

    const installments = await ChitsInstallment.findAll({
      where: {
        enrollment_id: { [Op.in]: inRange.map((e) => e.id) },
        payable_amount: { [Op.gt]: 0 },
        due_date: { [Op.lte]: asOn },
      },
      order: [['due_date', 'ASC']],
    });

    const payments = installments.length
      ? await CustomerPayment.findAll({
          where: { chits_installment_id: { [Op.in]: installments.map((i) => i.id) }, payment_status: 1 },
          attributes: ['chits_installment_id', 'received_amount', 'penalty_paid'],
        })
      : [];
    const paidBy = payments.reduce((acc, p) => {
      const k = p.chits_installment_id;
      acc[k] = acc[k] || { paid: 0, penalty: 0 };
      acc[k].paid += parseFloat(p.received_amount) || 0;
      acc[k].penalty += parseFloat(p.penalty_paid) || 0;
      return acc;
    }, {});

    // "Less At Credit" — money of theirs the office already holds.
    const advances = await MemberAdvance.findAll({
      where: { company_id, member_id: { [Op.in]: inRange.map((e) => e.subscriber_id) } },
      attributes: ['member_id', 'balance'],
    });
    const creditByMember = advances.reduce((acc, a) => {
      acc[a.member_id] = (acc[a.member_id] || 0) + (parseFloat(a.balance) || 0);
      return acc;
    }, {});

    const monthName = (d) => new Date(d).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }).toUpperCase();
    const newCharges = incidental_charges !== '' && incidental_charges != null
      ? parseFloat(incidental_charges) || 0
      : parseFloat(company?.notice_charges) || 0;

    const noticeNames = await holderNamesByEnrollment(inRange.map((e) => e.id));
    const rows = [];
    inRange.forEach((e) => {
      const mine = installments.filter((i) => i.enrollment_id === e.id);
      const lines = [];
      let dues = 0;
      let penalty = 0;

      mine.forEach((inst) => {
        const payable = parseFloat(inst.payable_amount) || 0;
        const paid = paidBy[inst.id]?.paid || 0;
        const pending = Math.max(0, payable - paid);
        if (pending <= 0) return;

        const instPenalty = Math.max(0, (parseFloat(inst.penalty_amount) || 0) - (paidBy[inst.id]?.penalty || 0));
        dues += pending;
        penalty += instPenalty;
        lines.push({
          installment_no: inst.installment_no,
          month: monthName(inst.due_date),
          due_date: inst.due_date,
          subscription: round2(pending),
          dividend: 0, // DFD/dividend column — not modelled yet
          net_due: round2(pending),
        });
      });

      // Only members who are behind by at least the requested number of months.
      if (lines.length < Math.max(1, parseInt(default_months, 10) || 1)) return;

      const credit = creditByMember[e.subscriber_id] || 0;
      const totalDue = round2(dues + penalty - credit + newCharges);

      rows.push({
        enrollment_id: e.id,
        member: {
          id: e.subscriber.id,
          name: noticeNames[e.id] || e.subscriber.name,
          member_code: e.subscriber.member_id,
          father_name: e.subscriber.parental_name || '',
          address: e.subscriber.address_info_street_name || '',
          mobile_number: e.subscriber.mobile_number || '',
        },
        group_name: e.group.group_name,
        ticket_number: e.group_position_number,
        chit_amount: round2(parseFloat(e.group.chit_amount) || 0),
        installments: e.group.no_of_installments,
        pso_number: e.group.pso_number || '0',
        lines,
        totals: {
          dues: round2(dues),
          penalty: round2(penalty),
          less_at_credit: round2(credit),
          old_incidental_charges: 0, // not modelled — see docs/LEGAL_NOTICE_TEMPLATES.md
          new_incidental_charges: round2(newCharges),
          total_due: totalDue,
        },
      });
    });

    rows.sort((a, b) => (parseInt(a.ticket_number, 10) || 0) - (parseInt(b.ticket_number, 10) || 0));

    return {
      notice_date: asOn,
      company: { name: company?.company_name || '', address: company?.company_address || '' },
      count: rows.length,
      rows,
    };
  }


  /**
   * Every recorded auction in a date range, one row each. Serves the bidders
   * list, the bids register, the dividend list and the GST and turnover
   * statements — they are different cuts of the same rows. Figures are shown as
   * the auction screen stored them; nothing is recalculated here.
   */
  async getAuctionRegister({ from_date, to_date, group_id, company_id }) {
    const round2 = (n) => parseFloat(Number(n || 0).toFixed(2));
    const where = { company_id };
    if (group_id) where.group_id = group_id;
    if (from_date && to_date) where.auction_date = { [Op.between]: [from_date, to_date] };
    else if (from_date) where.auction_date = { [Op.gte]: from_date };
    else if (to_date) where.auction_date = { [Op.lte]: to_date };

    const auctions = await Auction.findAll({ where, order: [['auction_date', 'ASC'], ['auction_number', 'ASC']] });
    if (auctions.length === 0) {
      return { summary: { auctions: 0, chit_value: 0, bid_loss: 0, commission: 0, gst: 0, dividend_pool: 0, prize: 0 }, rows: [] };
    }

    const groupIds = [...new Set(auctions.map((a) => a.group_id))];
    const groups = await ChitsGroup.findAll({ where: { id: { [Op.in]: groupIds } }, attributes: ['id', 'group_name', 'chit_amount', 'no_of_installments', 'scheme_configuration_id'] });
    const groupById = groups.reduce((acc, g) => { acc[g.id] = g; return acc; }, {});

    const bidderIds = [...new Set(auctions.map((a) => a.bidder_id).filter(Boolean))];
    const bidders = bidderIds.length
      ? await Member.findAll({ where: { id: { [Op.in]: bidderIds } }, attributes: ['id', 'name', 'member_id', 'mobile_number'] })
      : [];
    const bidderById = bidders.reduce((acc, m) => { acc[m.id] = m; return acc; }, {});

    // The winner's ticket: the auction row may not carry it, the enrollment does.
    const enrollments = bidderIds.length
      ? await Enrollment.findAll({
          where: { company_id, group_id: { [Op.in]: groupIds }, subscriber_id: { [Op.in]: bidderIds }, delete_status: 0 },
          attributes: ['group_id', 'subscriber_id', 'group_position_number'],
        })
      : [];
    const ticketOf = (gid, sid) => {
      const e = enrollments.find((x) => x.group_id === gid && x.subscriber_id === sid);
      return e ? e.group_position_number : null;
    };

    const rows = auctions.map((a) => {
      const g = groupById[a.group_id];
      const w = a.bidder_id ? bidderById[a.bidder_id] : null;
      const chitValue = round2(chitValueOf(a, g));
      return {
        id: a.id,
        auction_number: a.auction_number,
        auction_date: a.auction_date,
        group_id: a.group_id,
        group_name: (g && g.group_name) || '',
        installments: a.installments || (g && g.no_of_installments) || null,
        winner_id: a.bidder_id || null,
        winner_name: w ? w.name : '',
        winner_code: w ? w.member_id : '',
        winner_mobile: w ? w.mobile_number : '',
        ticket_number: a.ticket_number || (a.bidder_id ? ticketOf(a.group_id, a.bidder_id) : null),
        chit_value: chitValue,
        bid_amount: round2(a.bid_amount),
        bid_loss: round2(a.bid_loss),
        commission: round2(a.company_commission),
        commission_earned: commissionEarned(a, g),
        gst_percent: a.gst_number_percentage != null ? Number(a.gst_number_percentage) : null,
        gst: round2(a.gst_amount),
        net_prize_payable: round2(a.bid_payable),
        prize_paid: round2((Number(a.prize_paid_amount) || 0) + (Number(a.prize_advance_amount) || 0) + (Number(a.prize_adjusted_amount) || 0)),
        prize_net_payable: a.prize_net_payable == null ? null : round2(a.prize_net_payable),
        dividend_pool: round2(a.dividend_payable),
        dividend_per_subscriber: round2(a.dividend),
        subscription: round2(a.subscription_amount),
        net_subscription: round2(a.net_payable),
        minutes_filing_date: a.minutes_filing_date || null,
        due_date: a.due_date || null,
      };
    });

    const sum = (k) => round2(rows.reduce((s, r) => s + (r[k] || 0), 0));
    return {
      summary: {
        auctions: rows.length,
        chit_value: sum('chit_value'),
        bid_loss: sum('bid_loss'),
        prize: sum('bid_amount'),
        commission: sum('commission'),
        gst: sum('gst'),
        dividend_pool: sum('dividend_pool'),
      },
      rows,
    };
  }


  /**
   * Verified receipts in a date range, one row each, with the money split by
   * how it came in. Serves the Daily Collection Register, the monthly summary
   * and the cheque enquiry. A mixed receipt is split using its stored cash /
   * UPI / bank parts; money applied from a member's advance (mode 6) is kept
   * apart because it is not fresh money.
   */
  async getCollectionRegister({ from_date, to_date, group_id, payment_mode, company_id }) {
    const round2 = (n) => parseFloat(Number(n || 0).toFixed(2));
    const MODE = { 1: 'Cash', 2: 'UPI', 3: 'Cheque', 4: 'Bank', 5: 'Mixed', 6: 'From Advance', 7: 'Prize Adjustment', 8: 'From Bid Advance' };

    const where = { payment_status: 1 };
    if (from_date && to_date) where.payment_date = { [Op.between]: [from_date, to_date] };
    else if (from_date) where.payment_date = { [Op.gte]: from_date };
    else if (to_date) where.payment_date = { [Op.lte]: to_date };
    if (Number(payment_mode) === 3) {
      // Cheque enquiry: office cheque and D.D. receipts are stored with code 5, so they are found by the picked mode, or
      // on older rows by a cheque number with only a bank amount (sheet row 147).
      const none = { [Op.or]: [null, 0] };
      where[Op.or] = [
        { payment_mode: 3 },
        { receipt_mode: { [Op.in]: ['CHEQUE', 'DD'] } },
        { payment_mode: 5, receipt_mode: null, cheque_number: { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] }, bank_amount: { [Op.gt]: 0 }, cash_amount: none, upi_amount: none },
      ];
    } else if (payment_mode) where.payment_mode = payment_mode;

    const enrollmentWhere = { company_id };
    if (group_id) enrollmentWhere.group_id = group_id;

    const payments = await CustomerPayment.findAll({
      where,
      include: [{
        model: ChitsInstallment, as: 'installment', required: true, attributes: ['id', 'installment_no', 'due_date'],
        include: [{
          model: Enrollment, as: 'enrollment', required: true, where: enrollmentWhere,
          attributes: ['id', 'group_id', 'group_position_number', 'subscriber_id'],
          include: [
            { model: Member, as: 'subscriber', attributes: ['id', 'name', 'member_id'] },
            { model: ChitsGroup, as: 'group', attributes: ['id', 'group_name'] },
          ],
        }],
      }],
      order: [['payment_date', 'ASC'], ['createdAt', 'ASC']],
    });

    // Who collected it: the agent for field collections, else whoever recorded it.
    const subIds = [...new Set(payments.map((p) => p.collection_agent_amount_id).filter(Boolean))];
    const subs = subIds.length
      ? await CollectionAgentAmount.findAll({
          where: { id: { [Op.in]: subIds } },
          attributes: ['id', 'collection_agent_id'],
          include: [{ model: Member, as: 'collection_agent', attributes: ['id', 'name'] }],
        })
      : [];
    const agentBySub = subs.reduce((acc, s) => { acc[s.id] = s.collection_agent ? s.collection_agent.name : ''; return acc; }, {});
    const holderNames = await holderNamesByEnrollment(payments.map((p) => p.installment.enrollment.id));

    const rows = payments.map((p) => {
      const e = p.installment.enrollment;
      const total = (parseFloat(p.received_amount) || 0) + (parseFloat(p.penalty_paid) || 0);
      const split = { cash: 0, upi: 0, bank: 0, cheque: 0, advance: 0, prize: 0, bid_advance: 0, other: 0 };
      const mode = Number(p.payment_mode);
      const parts = (parseFloat(p.cash_amount) || 0) + (parseFloat(p.upi_amount) || 0) + (parseFloat(p.bank_amount) || 0);

      if (mode === 6) split.advance = total;
      else if (mode === 7) split.prize = total;
      else if (mode === 8) split.bid_advance = total;
      else if (mode === 3) split.cheque = total;
      else if (parts > 0) {
        split.cash = parseFloat(p.cash_amount) || 0;
        split.upi = parseFloat(p.upi_amount) || 0;
        split.bank = parseFloat(p.bank_amount) || 0;
        const rest = total - parts;
        if (Math.abs(rest) > 0.009) split.other = rest; // parts that don't add up are shown, not hidden
      } else if (mode === 1) split.cash = total;
      else if (mode === 2) split.upi = total;
      else if (mode === 4) split.bank = total;
      else split.other = total;

      return {
        id: p.id,
        payment_date: p.payment_date,
        receipt_number: p.receipt_number || '',
        member_name: holderNames[e.id] || (e.subscriber ? e.subscriber.name : ''),
        member_code: e.subscriber ? e.subscriber.member_id : '',
        group_name: e.group ? e.group.group_name : '',
        ticket_number: e.group_position_number,
        installment_no: p.installment.installment_no,
        mode,
        mode_label: receiptModeName(p, MODE),
        received: round2(p.received_amount),
        penalty: round2(p.penalty_paid),
        total: round2(total),
        total_words: require('../utils/numberToWords').numberToWordsIndian(Math.round(total)),
        cash: round2(split.cash),
        upi: round2(split.upi),
        bank: round2(split.bank),
        cheque: round2(split.cheque),
        advance: round2(split.advance),
        prize: round2(split.prize),
        bid_advance: round2(split.bid_advance),
        other: round2(split.other),
        cheque_number: p.cheque_number || '',
        cheque_date: p.cheque_date || null,
        reference: p.transaction_reference || '',
        collected_by: p.collection_agent_amount_id
          ? agentBySub[p.collection_agent_amount_id] || 'Agent'
          : p.recorded_by_name || 'Office',
        source: p.collection_agent_amount_id ? 'Agent' : 'Office',
      };
    });

    const sum = (k) => round2(rows.reduce((s, r) => s + (r[k] || 0), 0));
    const company = await Company.findByPk(company_id, { attributes: ['company_name', 'company_address', 'gst_number'] });
    return {
      company: {
        name: company ? company.company_name : '',
        address: company ? company.company_address || '' : '',
        gst_number: company ? company.gst_number || '' : '',
      },
      summary: {
        receipts: rows.length,
        total: sum('total'),
        cash: sum('cash'),
        upi: sum('upi'),
        bank: sum('bank'),
        cheque: sum('cheque'),
        advance: sum('advance'),
        prize: sum('prize'),
        bid_advance: sum('bid_advance'),
        other: sum('other'),
        other: sum('other'),
        penalty: sum('penalty'),
      },
      rows,
    };
  }


  /**
   * Every live enrollment with the member behind it. The group-wise subscriber
   * list and the persons report are two views of these rows.
   */
  async getSubscriberRegister({ group_id, company_id }) {
    const where = { company_id, delete_status: 0 };
    if (group_id) where.group_id = group_id;

    const enrollments = await Enrollment.findAll({
      where,
      include: [
        { model: Member, as: 'subscriber', attributes: ['id', 'name', 'member_id', 'mobile_number', 'parental_name', 'is_active'] },
        { model: Member, as: 'collection_agent', attributes: ['id', 'name'], required: false },
        { model: Member, as: 'business_agent', attributes: ['id', 'name'], required: false },
        { model: ChitsGroup, as: 'group', attributes: ['id', 'group_name', 'chit_amount', 'chits_group_status'], required: true, where: { is_deleted_status: 0 } },
        { model: Area, as: 'area', attributes: ['id', 'area_name'], required: false },
      ],
      order: [['group_id', 'ASC'], ['group_position_number', 'ASC']],
    });

    const prizedIds = await prizedTicketIds(enrollments);
    const holderNames = await holderNamesByEnrollment(enrollments.map((e) => e.id));

    const rows = enrollments
      .filter((e) => e.subscriber)
      .map((e) => ({
        enrollment_id: e.id,
        member_id: e.subscriber.id,
        member_code: e.subscriber.member_id,
        name: holderNames[e.id] || e.subscriber.name,
        father_name: e.subscriber.parental_name || '',
        mobile_number: e.subscriber.mobile_number || '',
        group_id: e.group_id,
        group_name: e.group.group_name,
        chit_amount: parseFloat(e.group.chit_amount) || 0,
        ticket_number: e.group_position_number,
        enrollment_date: e.enrollment_date,
        is_prized: prizedIds.has(e.id),
        collection_agent: (e.collection_agent && e.collection_agent.name) || '',
        business_agent: (e.business_agent && e.business_agent.name) || '',
        area_name: (e.area && e.area.area_name) || '',
      }));

    return { count: rows.length, members: new Set(rows.map((r) => r.member_id)).size, rows };
  }

  /**
   * Members who look like the same person: same mobile number, or same name
   * once case and spacing are ignored. Nothing is merged — this only points.
   */
  async getRepeatedPersons({ match = 'mobile', company_id }) {
    const members = await Member.findAll({
      where: { company_id, is_deleted_status: 0 },
      attributes: ['id', 'name', 'member_id', 'mobile_number', 'parental_name', 'createdAt'],
      order: [['createdAt', 'ASC']],
    });

    const keyOf = (m) => {
      if (match === 'name') return (m.name || '').toLowerCase().replace(/\s+/g, ' ').trim();
      const digits = String(m.mobile_number || '').replace(/\D/g, '');
      return digits.length >= 10 ? digits.slice(-10) : ''; // last 10: ignores +91 / 0 prefixes
    };

    const groups = {};
    members.forEach((m) => {
      const k = keyOf(m);
      if (!k) return;
      (groups[k] = groups[k] || []).push({
        id: m.id,
        name: m.name,
        member_code: m.member_id,
        mobile_number: m.mobile_number || '',
        father_name: m.parental_name || '',
        created_at: m.createdAt,
      });
    });

    const rows = Object.entries(groups)
      .filter(([, list]) => list.length > 1)
      .map(([key, list]) => ({ key, count: list.length, members: list }))
      .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));

    return { match, sets: rows.length, members: rows.reduce((s, r) => s + r.count, 0), rows };
  }


  /**
   * A member's account copy for one ticket: the instalments that have fallen
   * due (debits) and the verified receipts against them (credits), with a
   * running balance. Future instalments are not debited — only what was due by
   * the as-on date, the same rule the outstanding reports use.
   */
  async getAccountCopy({ member_id, enrollment_id, as_on_date, company_id }) {
    const asOn = as_on_date || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const round2 = (n) => parseFloat(Number(n || 0).toFixed(2));
    const MODE = { 1: 'Cash', 2: 'UPI', 3: 'Cheque', 4: 'Bank', 5: 'Mixed', 6: 'From Advance' };

    const member = await Member.findOne({
      where: { id: member_id, company_id },
      attributes: ['id', 'name', 'member_id', 'mobile_number', 'parental_name'],
    });
    if (!member) throw new Error('Member not found');

    const enrollments = await Enrollment.findAll({
      where: { company_id, subscriber_id: member.id, delete_status: 0 },
      include: [{ model: ChitsGroup, as: 'group', attributes: ['id', 'group_name', 'chit_amount', 'no_of_installments'], required: true }],
      order: [['enrollment_date', 'ASC'], ['id', 'ASC']],
    });
    const tickets = enrollments.map((e) => ({
      enrollment_id: e.id,
      group_name: e.group.group_name,
      ticket_number: e.group_position_number,
    }));

    const chosen = enrollment_id ? enrollments.find((e) => String(e.id) === String(enrollment_id)) : enrollments[0];
    const base = {
      as_on_date: asOn,
      member: { id: member.id, name: member.name, member_code: member.member_id, mobile_number: member.mobile_number || '', father_name: member.parental_name || '' },
      tickets,
    };
    if (!chosen) return { ...base, ticket: null, receipts: [], ledger: [], totals: null };

    const installments = await ChitsInstallment.findAll({
      where: { enrollment_id: chosen.id },
      order: [['due_date', 'ASC'], ['installment_no', 'ASC']],
    });
    const payments = installments.length
      ? await CustomerPayment.findAll({
          where: { chits_installment_id: { [Op.in]: installments.map((i) => i.id) }, payment_status: 1 },
          order: [['payment_date', 'ASC'], ['createdAt', 'ASC']],
        })
      : [];
    const instNoById = installments.reduce((acc, i) => { acc[i.id] = i.installment_no; return acc; }, {});

    const receipts = payments.map((p) => ({
      id: p.id,
      date: p.payment_date,
      receipt_number: p.receipt_number || '',
      installment_no: instNoById[p.chits_installment_id],
      received: round2(p.received_amount),
      penalty: round2(p.penalty_paid),
      total: round2((parseFloat(p.received_amount) || 0) + (parseFloat(p.penalty_paid) || 0)),
      mode: receiptModeName(p, MODE),
    }));

    // Debits: instalments due by the as-on date. Credits: every verified receipt.
    const entries = [];
    installments
      .filter((i) => String(i.due_date) <= asOn && (parseFloat(i.payable_amount) || 0) > 0)
      .forEach((i) => entries.push({
        date: i.due_date, order: 0, particulars: `Instalment ${i.installment_no} due`,
        debit: round2(i.payable_amount), credit: 0,
      }));
    receipts.forEach((r) => entries.push({
      date: r.date, order: 1,
      particulars: `Receipt ${r.receipt_number || ''} — Inst. ${r.installment_no} (${r.mode})`.replace('  ', ' '),
      debit: 0, credit: r.received, // penalty is shown on the receipt, not against the instalment balance
    }));
    entries.sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.order - b.order);

    let balance = 0;
    const ledger = entries.map((e) => {
      balance = round2(balance + e.debit - e.credit);
      return { date: e.date, particulars: e.particulars, debit: e.debit, credit: e.credit, balance };
    });

    const debits = round2(ledger.reduce((s, l) => s + l.debit, 0));
    const credits = round2(ledger.reduce((s, l) => s + l.credit, 0));

    return {
      ...base,
      ticket: {
        enrollment_id: chosen.id,
        group_name: chosen.group.group_name,
        ticket_number: chosen.group_position_number,
        chit_amount: round2(chosen.group.chit_amount),
        installments: chosen.group.no_of_installments,
        enrollment_date: chosen.enrollment_date,
      },
      receipts,
      ledger,
      totals: {
        due: debits,
        paid: credits,
        penalty_paid: round2(receipts.reduce((s, r) => s + r.penalty, 0)),
        balance: round2(debits - credits), // positive = member owes; negative = paid ahead
      },
    };
  }


  /**
   * Member Account (tester sheet row 41): one member, several tickets, as on a date.
   *   1. Member details.  2. Chit accounts and instalment status (one row per selected ticket).
   *   3. Receipt-wise details for the selected tickets up to and including the date.
   * `enrollment_ids` narrows the tickets; empty/omitted = all of the member's tickets (Running, Completed
   * and Upcoming alike). Paid amounts, balances and instalment status are as on `as_on_date`.
   */
  async getMemberAccount({ member_id, enrollment_ids, as_on_date, company_id }) {
    const { penaltyOwed } = require('./installmentBalanceHelper');
    // No date sent = the business date, like every other "as of today" rule (L56).
    const asOn = as_on_date || (await businessDateStr());
    const round2 = (n) => parseFloat(Number(n || 0).toFixed(2));
    const MODE = { 1: 'Cash', 2: 'UPI', 3: 'Cheque', 4: 'Bank', 5: 'Mixed', 6: 'From Advance', 7: 'B.P.Adj', 8: 'From Bid Advance' };
    const GROUP_STATUS = { 0: 'Upcoming', 1: 'Running', 2: 'Completed' };
    const dateStr = (d) => (d ? String(d).slice(0, 10) : null);
    const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const fmtMonth = (dateVal) => {
      if (!dateVal) return '';
      const parts = String(dateVal).slice(0, 10).split('-');
      if (parts.length < 2) return '';
      const mIdx = parseInt(parts[1], 10) - 1;
      return `${MONTH_NAMES[mIdx] || ''} ${parts[0]}`;
    };

    const company = await Company.findByPk(company_id, {
      attributes: ['id', 'company_name', 'company_address'],
    });

    const member = await Member.findOne({
      where: { id: member_id, company_id },
      attributes: ['id', 'name', 'member_id', 'mobile_number', 'upload_image', 'rep_by_first_name', 'address_info_address'],
    });
    if (!member) throw new Error('Member not found');

    const jointMemberships = await EnrollmentJointHolder.findAll({
      where: { member_id: member.id, removed_on: null },
      attributes: ['enrollment_id', 'share_percent'],
      raw: true,
    });
    const jointMembershipIds = jointMemberships.map((j) => j.enrollment_id);

    const enrollments = await Enrollment.findAll({
      where: {
        company_id,
        delete_status: 0,
        [Op.or]: [
          { subscriber_id: member.id },
          ...(jointMembershipIds.length ? [{ id: { [Op.in]: jointMembershipIds } }] : []),
        ],
      },
      include: [
        {
          model: ChitsGroup, as: 'group',
          attributes: [
            'id', 'group_name', 'chit_amount', 'no_of_installments', 'installment_amount', 'scheme_configuration_id',
            'chits_group_status', 'chit_start_date', 'commencement_date', 'chit_end_date', 'term_date',
            'pso_number', 'pso_date', 'chit_agreement_number', 'ca_date', 'company_commission'
          ],
          required: true
        },
        { model: Member, as: 'subscriber', attributes: ['id', 'name', 'mobile_number'], required: false },
        {
          model: EnrollmentJointHolder, as: 'joint_holders',
          required: false,
          where: { removed_on: null },
          attributes: ['id', 'member_id', 'share_percent'],
          include: [{ model: Member, as: 'member', attributes: ['id', 'name', 'mobile_number'], required: false }],
        },
        { model: Member, as: 'collection_agent', attributes: ['id', 'name'], required: false },
        { model: Member, as: 'business_agent', attributes: ['id', 'name'], required: false },
      ],
      order: [['enrollment_date', 'ASC'], ['id', 'ASC']],
    });
    const holderNamesMap = await holderNamesByEnrollment(enrollments.map((e) => e.id));
    const tickets = enrollments.map((e) => {
      const jointList = (e.joint_holders || []).filter((j) => j.member);
      const isJoint = jointList.length > 0;
      const jointTotal = jointList.reduce((s, j) => s + (parseFloat(j.share_percent) || 0), 0);
      const mainShare = parseFloat(e.main_holder_share) || Math.max(0, 100 - jointTotal);
      const myJoint = jointList.find((j) => Number(j.member_id) === Number(member.id));
      const myShare = Number(e.subscriber_id) === Number(member.id) ? mainShare : (myJoint ? (parseFloat(myJoint.share_percent) || 0) : 100);
      return {
        enrollment_id: e.id,
        group_name: e.group.group_name,
        ticket_number: e.group_position_number,
        group_status: GROUP_STATUS[Number(e.group.chits_group_status)] || 'Running',
        is_joint: isJoint,
        member_share_percent: isJoint ? myShare : 100,
        holder_names: holderNamesMap[e.id] || (e.subscriber ? e.subscriber.name : member.name),
      };
    });

    const wanted = Array.isArray(enrollment_ids) && enrollment_ids.length ? new Set(enrollment_ids.map(String)) : null;
    const chosen = wanted ? enrollments.filter((e) => wanted.has(String(e.id))) : enrollments;
    const base = {
      as_on_date: asOn,
      company: {
        name: company?.company_name || 'BONAGIRI CHITS',
        address: company?.company_address || '15-1-26/2, Potti Sriramulu Road, Bonagiri Complex, Mandapeta-533308',
      },
      member: {
        id: member.id,
        name: member.name,
        member_code: member.member_id,
        mobile_number: member.mobile_number || '',
        rep_by: member.rep_by_first_name || '',
        photo: member.upload_image || null,
        address: member.address_info_address || '',
      },
      tickets,
    };
    if (chosen.length === 0) {
      return { ...base, accounts: [], receipts: [], summary: { total_paid: 0, outstanding: 0, penalty: 0, current_payable: 0 } };
    }

    const installments = await ChitsInstallment.findAll({
      where: { enrollment_id: { [Op.in]: chosen.map((e) => e.id) } },
      order: [['installment_no', 'ASC']],
    });
    const payments = installments.length
      ? await CustomerPayment.findAll({
          where: { chits_installment_id: { [Op.in]: installments.map((i) => i.id) }, payment_status: 1, payment_date: { [Op.lte]: asOn } },
          attributes: [
            'id', 'chits_installment_id', 'receipt_number', 'tr_series', 'tr_number',
            'payment_date', 'payment_mode', 'received_amount', 'penalty_paid',
            'receipt_mode', 'cash_amount', 'upi_amount', 'bank_amount',
            'charges_amount', 'cheque_number', 'narration', 'collection_agent_amount_id', 'payer_member_id', 'createdAt'
          ],
          include: [{ model: CollectionAgentAmount, as: 'collection_submission', attributes: ['member_id'], required: false }],
          order: [['payment_date', 'ASC'], ['createdAt', 'ASC']],
        })
      : [];
    // Penalty waived on these instalments (sheet row 117), shown in the Discount column.
    const waivers = installments.length
      ? await PenaltyWaiver.findAll({
          where: { company_id, chits_installment_id: { [Op.in]: installments.map((i) => i.id) } },
          attributes: ['chits_installment_id', 'amount', 'createdAt'],
          order: [['createdAt', 'ASC']],
          raw: true,
        })
      : [];
    const wonRows = await Auction.findAll({
      where: { company_id, group_id: { [Op.in]: [...new Set(chosen.map((e) => e.group_id))] } },
      attributes: ['id', 'group_id', 'ticket_number', 'auction_number', 'auction_date', 'chit_amount', 'bid_loss', 'company_commission', 'dividend', 'bid_payable', 'dividend_installment_no'],
      raw: true,
    });
    const won = new Set(wonRows.map((a) => `${a.group_id}:${a.ticket_number}`));
    const auctionByGroupTicket = new Map(wonRows.map((a) => [`${a.group_id}:${a.ticket_number}`, a]));
    const dividendInstsByGroup = new Map();
    wonRows.forEach((a) => {
      if ((parseFloat(a.dividend) || 0) > 0) {
        const targetNo = dividendMonthOf(a);
        if (targetNo != null) {
          if (!dividendInstsByGroup.has(a.group_id)) dividendInstsByGroup.set(a.group_id, new Set());
          dividendInstsByGroup.get(a.group_id).add(Number(targetNo));
        }
      }
    });

    const wonAuctionIds = wonRows.map((a) => a.id);
    const prizePayments = wonAuctionIds.length ? await PrizePayment.findAll({
      where: { auction_id: { [Op.in]: wonAuctionIds }, is_deleted: 0, payment_type: { [Op.in]: [1, 3] }, payment_date: { [Op.lte]: asOn } },
      attributes: ['auction_id', 'amount', 'payment_date'],
      raw: true
    }) : [];
    const prizePaidByAuction = new Map();
    // Dues taken out of the prize (B.P.Adj, payment mode 7) and out of a bid advance (mode 8), up to the date (sheet row 129).
    const bpAdjustedByAuction = new Map();
    if (wonAuctionIds.length) {
      const adjRows = await CustomerPayment.findAll({
        where: { prize_auction_id: { [Op.in]: wonAuctionIds }, payment_mode: 7, payment_status: 1, payment_date: { [Op.lte]: asOn } },
        attributes: ['prize_auction_id', 'received_amount', 'penalty_paid'],
        raw: true,
      });
      adjRows.forEach((p) => bpAdjustedByAuction.set(p.prize_auction_id, round2((bpAdjustedByAuction.get(p.prize_auction_id) || 0) + (parseFloat(p.received_amount) || 0) + (parseFloat(p.penalty_paid) || 0))));
    }
    const advanceByEnrollment = new Map();
    const addAdvance = (id, amt) => advanceByEnrollment.set(id, round2((advanceByEnrollment.get(id) || 0) + (parseFloat(amt) || 0)));
    const chosenIds = chosen.map((e) => e.id);
    (await PrizePayment.findAll({
      where: { enrollment_id: { [Op.in]: chosenIds }, payment_type: 2, is_deleted: 0, payment_date: { [Op.lte]: asOn } },
      attributes: ['enrollment_id', 'amount'], raw: true,
    })).forEach((p) => addAdvance(p.enrollment_id, p.amount));
    (await CustomerPayment.findAll({
      where: { adjust_from_enrollment_id: { [Op.in]: chosenIds }, payment_mode: 8, payment_status: 1, payment_date: { [Op.lte]: asOn } },
      attributes: ['adjust_from_enrollment_id', 'received_amount'], raw: true,
    })).forEach((p) => addAdvance(p.adjust_from_enrollment_id, p.received_amount));
    const holderDues = await holderDuesByEnrollment(chosen.map((e) => e.id), asOn);
    const ticketMetaById = new Map(tickets.map((t) => [t.enrollment_id, t]));
    prizePayments.forEach((p) => {
      const cur = prizePaidByAuction.get(p.auction_id) || { amount: 0, date: null };
      cur.amount += parseFloat(p.amount) || 0;
      if (!cur.date || p.payment_date > cur.date) cur.date = p.payment_date;
      prizePaidByAuction.set(p.auction_id, cur);
    });

    const instByEnrollment = new Map();
    installments.forEach((i) => {
      if (!instByEnrollment.has(i.enrollment_id)) instByEnrollment.set(i.enrollment_id, []);
      instByEnrollment.get(i.enrollment_id).push(i);
    });
    // Joint ticket (sheet row 112): the account copy is the viewed holder's own. They owe their share of every
    // instalment; a receipt that names its payer belongs to that holder only, one with no named payer counts for
    // each holder by share. Same rule as holderDuesByEnrollment and the apps. A single-holder ticket has ratio 1.
    const enrollmentOfInst = new Map(installments.map((i) => [i.id, i.enrollment_id]));
    const ratioOf = (enrollmentId) => {
      const t = ticketMetaById.get(enrollmentId);
      return t && t.is_joint ? (Number(t.member_share_percent) || 0) / 100 : 1;
    };
    const paidByInst = new Map();
    const penaltyPaidByInst = new Map();
    const memberPayments = [];
    payments.forEach((p) => {
      const enrollmentId = enrollmentOfInst.get(p.chits_installment_id);
      const isJoint = !!ticketMetaById.get(enrollmentId)?.is_joint;
      const payer = p.collection_submission ? Number(p.collection_submission.member_id) : (p.payer_member_id ? Number(p.payer_member_id) : null);
      if (isJoint && payer != null && payer !== Number(member.id)) return; // the other holder's receipt
      const part = isJoint && payer == null ? ratioOf(enrollmentId) : 1;
      const mine = {
        row: p,
        shared: part !== 1,
        received: round2((parseFloat(p.received_amount) || 0) * part),
        penalty: round2((parseFloat(p.penalty_paid) || 0) * part),
        charges: round2((parseFloat(p.charges_amount) || 0) * part),
      };
      memberPayments.push(mine);
      paidByInst.set(p.chits_installment_id, round2((paidByInst.get(p.chits_installment_id) || 0) + mine.received));
      penaltyPaidByInst.set(p.chits_installment_id, round2((penaltyPaidByInst.get(p.chits_installment_id) || 0) + mine.penalty));
    });
    const waiversByInst = new Map();
    waivers.forEach((w) => {
      const on = new Date(w.createdAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      if (on > asOn) return;
      if (!waiversByInst.has(w.chits_installment_id)) waiversByInst.set(w.chits_installment_id, []);
      waiversByInst.get(w.chits_installment_id).push({ on, amount: parseFloat(w.amount) || 0 });
    });

    const accounts = chosen.map((e) => {
      const list = instByEnrollment.get(e.id) || [];
      const ratio = ratioOf(e.id);
      const payableOf = (i) => round2((parseFloat(i.payable_amount) || 0) * ratio);
      const penaltyDueOf = (i) => penaltyOwed((parseFloat(i.penalty_amount) || 0) * ratio, penaltyPaidByInst.get(i.id) || 0);
      const due = list.filter((i) => dateStr(i.due_date) <= asOn);
      let paidCount = 0; let pendingAmount = 0; let paidAmount = 0; let penalty = 0;
      list.forEach((i) => { paidAmount = round2(paidAmount + (paidByInst.get(i.id) || 0)); });
      due.forEach((i) => {
        const payable = payableOf(i);
        const paid = paidByInst.get(i.id) || 0;
        if (paid + 0.005 >= payable) paidCount += 1;
        else pendingAmount = round2(pendingAmount + (payable - paid));
        penalty = round2(penalty + penaltyDueOf(i));
      });
      // Next due date / monthly due come from the chit schedule: the first instalment on or after the date.
      const upcoming = list.find((i) => dateStr(i.due_date) >= asOn) || null;
      const monthlyRef = upcoming || list[list.length - 1] || null;
      const g = e.group;

      const isFixedScheme = Boolean(g.scheme_configuration_id);
      const grossInst = round2((parseFloat(g.chit_amount) || 0) / (parseInt(g.no_of_installments, 10) || 1));
      const baseInst = round2((parseFloat(g.installment_amount) || grossInst) * ratio);
      const dividendMonths = isFixedScheme ? new Set() : (dividendInstsByGroup.get(g.id) || new Set());
      const instMap = new Map(list.map((i) => [i.id, i]));
      const enPayments = memberPayments.filter((m) => instMap.has(m.row.chits_installment_id));

      // Each waiver shows once: on the first receipt of that instalment made on or after the waiver, else on its last receipt.
      const waivedByReceipt = new Map();
      (list || []).forEach((i) => {
        const receiptsOfInst = enPayments.filter((m) => m.row.chits_installment_id === i.id);
        if (!receiptsOfInst.length) return;
        (waiversByInst.get(i.id) || []).forEach((w) => {
          const target = receiptsOfInst.find((m) => dateStr(m.row.payment_date) >= w.on) || receiptsOfInst[receiptsOfInst.length - 1];
          waivedByReceipt.set(target.row.id, round2((waivedByReceipt.get(target.row.id) || 0) + w.amount * ratio));
        });
      });

      // Calculate running receipts and Cr/Dr balance for Form VII
      let cumPaid = 0;
      let cumPayable = 0;
      const seenInst = new Set();
      const receiptsTable = enPayments.map((m) => {
        const p = m.row;
        const inst = instMap.get(p.chits_installment_id);
        const recAmt = m.received;
        const penAmt = m.penalty;
        const chgAmt = m.charges;
        // A receipt for charges only is filed under the ticket's first instalment but pays none of it.
        const chargesOnly = recAmt <= 0 && penAmt <= 0 && chgAmt > 0;
        // The instalment's amounts show once (sheet row 113): later receipts of the same instalment are flagged.
        const repeat = chargesOnly || (inst ? seenInst.has(inst.id) : false);
        if (inst && !repeat) {
          seenInst.add(inst.id);
          cumPayable += payableOf(inst);
        }
        const waived = waivedByReceipt.get(p.id) || 0;
        const totalReceipt = round2(recAmt + penAmt + chgAmt);
        cumPaid += recAmt;

        const diff = round2(cumPaid - cumPayable);
        let creditDue = '0 Dr';
        if (diff > 0.005) {
          creditDue = `${Math.round(diff)} Cr`;
        } else if (diff < -0.005) {
          creditDue = `${Math.round(Math.abs(diff))} Dr`;
        }

        const netPayable = inst ? payableOf(inst) : baseInst;
        // Only treat the gap below baseInst as dividend when an open-auction dividend actually targeted this instalment.
        const hasDividend = inst && dividendMonths.has(Number(inst.installment_no));
        const divAmt = hasDividend ? round2(Math.max(0, baseInst - netPayable)) : 0;
        const instAmt = divAmt > 0 ? round2(netPayable + divAmt) : netPayable;
        const trNo = p.tr_series && p.tr_number ? `${p.tr_series} / ${p.tr_number}` : (p.receipt_number || '—');
        const monthStr = inst ? `${inst.installment_no} ${fmtMonth(inst.due_date)}` : '';

        return {
          id: p.id,
          receipt_date: dateStr(p.payment_date),
          receipt_no: trNo,
          mode: receiptModeName(p, MODE, 'Cash'),
          cheque_no: p.cheque_number || '',
          month_year: monthStr,
          dividend: divAmt,
          net_payable: netPayable,
          inst_amount: instAmt,
          sub_amount: round2(recAmt),
          charges: round2(chgAmt),
          // Penalty = what applied on this receipt (paid + waived); Discount = the part waived (sheet rows 116 / 117).
          penalty: round2(penAmt + waived),
          discount: waived,
          same_installment: repeat,
          shared: m.shared,
          rect_total: totalReceipt,
          credit_due: creditDue,
          remarks: p.narration || '',
        };
      });

      // Calculate dues table for unpaid/remaining installments (Form VII Page 2)
      // Only instalments due up to the date; a partly paid one stays until it is cleared, and so does one
      // that still owes penalty (sheet rows 114, 115, 118).
      const unpaidInsts = due.filter((i) => {
        const paid = paidByInst.get(i.id) || 0;
        return (payableOf(i) - paid) > 0.005 || penaltyDueOf(i) > 0.005;
      });

      let dueSum = 0;
      const duesTable = unpaidInsts.map((i) => {
        const payable = payableOf(i);
        const paid = paidByInst.get(i.id) || 0;
        const netDue = round2(Math.max(0, payable - paid));
        const penaltyDue = penaltyDueOf(i);
        const hasDividend = dividendMonths.has(Number(i.installment_no));
        const divAmt = hasDividend ? round2(Math.max(0, baseInst - payable)) : 0;
        dueSum += netDue;
        return {
          installment_no: i.installment_no,
          month: fmtMonth(i.due_date),
          dividend: divAmt,
          net_due: netDue,
          due_date: dateStr(i.due_date),
          payable,
          paid,
          days_pending: daysLate(i, asOn, netDue > 0.005),
          penalty: penaltyDue,
          total_due: round2(netDue + penaltyDue),
        };
      });

      const creditBalance = Math.max(0, round2(cumPaid - cumPayable));
      const balanceDue = round2(Math.max(0, dueSum - creditBalance));
      const totalDue = round2(balanceDue + penalty);

      const duesSummary = {
        due: round2(dueSum),
        less_at_cr: creditBalance,
        balance_due: balanceDue,
        penalty,
        bank_charges: 0,
        inc_charges: 0,
        other_charges: 0,
        total_due: totalDue,
      };

      // Auction Particulars (Form VII Page 2)
      let auctionParticulars = null;
      const au = auctionByGroupTicket.get(`${e.group_id}:${e.group_position_number}`);
      if (au) {
        const prPaid = prizePaidByAuction.get(au.id) || { amount: 0, date: null };
        const chitAmt = parseFloat(au.chit_amount) || parseFloat(g.chit_amount) || 0;
        const compComm = parseFloat(au.company_commission) || 0;
        const bidPayable = parseFloat(au.bid_payable) || 0;
        const divMembers = Math.max(0, (parseFloat(au.bid_loss) || 0) - compComm);
        const paidAmt = round2(prPaid.amount || 0);
        const bpAdjusted = bpAdjustedByAuction.get(au.id) || 0;
        const lessAdvance = advanceByEnrollment.get(e.id) || 0;
        const balanceAmt = round2(Math.max(0, bidPayable - bpAdjusted - lessAdvance - paidAmt));

        auctionParticulars = {
          date_of_auction: dateStr(au.auction_date),
          auction_no: au.auction_number,
          chit_amount: chitAmt,
          company_commission: compComm,
          dividend_to_members: divMembers,
          bid_payable: bidPayable,
          bp_adjustments: bpAdjusted,
          less_advance: lessAdvance,
          balance_amount: balanceAmt,
          paid_amount: paidAmt,
          payment_date: dateStr(prPaid.date) || '',
        };
      }

      const totalExpected = round2(list.reduce((s, i) => s + payableOf(i), 0));
      const agentName = (e.collection_agent && e.collection_agent.name) || (e.business_agent && e.business_agent.name) || '';
      const tkMeta = ticketMetaById.get(e.id) || {};

      return {
        enrollment_id: e.id,
        is_joint: !!tkMeta.is_joint,
        member_share_percent: tkMeta.member_share_percent ?? 100,
        holder_names: tkMeta.holder_names || member.name,
        joint_holders: holderDues[e.id] || [],
        group_name: g.group_name,
        ticket_number: e.group_position_number,
        chit_reference: `${g.group_name} /${e.group_position_number}`,
        group_value: round2(g.chit_amount),
        no_of_installments: g.no_of_installments,
        commence_date: dateStr(g.commencement_date || g.chit_start_date),
        closing_date: dateStr(g.term_date || g.chit_end_date),
        ledger_balance: round2(Math.max(0, (parseFloat(g.chit_amount) || 0) * ratio - paidAmount)),
        pso_ca_number: `${g.pso_number || '0'}-${g.chit_agreement_number || '0'}`,
        enrol_date: dateStr(e.enrollment_date),
        last_paid_date: enPayments.length ? dateStr(enPayments[enPayments.length - 1].row.payment_date) : null,
        paid_upto: paidCount,
        position: won.has(`${e.group_id}:${e.group_position_number}`) ? 'PS' : 'NPS',
        to_be_paid: totalExpected || round2((parseFloat(g.chit_amount) || 0) * ratio),
        paid: paidAmount,
        balance_due: pendingAmount,
        rep_by: member.rep_by_first_name || '',
        agent_name: agentName,
        group_status: GROUP_STATUS[Number(g.chits_group_status)] || 'Running',
        chit_value: round2(g.chit_amount),
        duration_months: g.no_of_installments,
        monthly_due: monthlyRef ? payableOf(monthlyRef) : 0,
        won_status: won.has(`${e.group_id}:${e.group_position_number}`) ? 'Won' : 'Not Won',
        installments_due: due.length,
        installments_paid: paidCount,
        installments_pending: due.length - paidCount,
        next_due_date: upcoming ? dateStr(upcoming.due_date) : null,
        start_date: dateStr(g.commencement_date || g.chit_start_date),
        end_date: dateStr(g.chit_end_date) || (list.length ? dateStr(list[list.length - 1].due_date) : null),
        paid_amount: paidAmount,
        pending_amount: pendingAmount,
        penalty,
        total_payable: round2(pendingAmount + penalty),
        receipts_table: receiptsTable,
        dues_table: duesTable,
        dues_summary: duesSummary,
        auction_particulars: auctionParticulars,
      };
    });

    const labelOf = new Map(chosen.map((e) => [e.id, `${e.group.group_name} / #${e.group_position_number}`]));
    const instInfo = new Map(installments.map((i) => [i.id, { no: i.installment_no, enrollment_id: i.enrollment_id }]));
    const receipts = memberPayments.map(({ row: p, received, penalty: penaltyPaid }) => {
      const info = instInfo.get(p.chits_installment_id) || {};
      return {
        id: p.id,
        receipt_number: p.receipt_number || '',
        date: dateStr(p.payment_date),
        group_ticket: labelOf.get(info.enrollment_id) || '',
        installment_no: info.no ?? null,
        mode: receiptModeName(p, MODE),
        source: p.collection_agent_amount_id ? 'Agent' : 'Office',
        paid_amount: round2(received + penaltyPaid),
      };
    });

    const sum = (k) => round2(accounts.reduce((s, a) => s + a[k], 0));
    return {
      ...base,
      accounts,
      receipts,
      summary: {
        total_paid: sum('paid_amount'),
        outstanding: sum('pending_amount'),
        penalty: sum('penalty'),
        current_payable: sum('total_payable'),
      },
    };
  }


  /**
   * Every group's security deposit (FDR). A group's FDR becomes due for release
   * once the group has completed (status 2); until then it stays pledged.
   */
  async getFdrStatement({ company_id }) {
    const round2 = (n) => parseFloat(Number(n || 0).toFixed(2));
    const STATUS = { 0: 'Planning', 1: 'Running', 2: 'Completed' };
    const groups = await ChitsGroup.findAll({
      where: { company_id, is_deleted_status: 0 },
      order: [['group_name', 'ASC']],
    });
    const rows = groups
      .filter((g) => g.fdr_number || (parseFloat(g.fdr_amount) || 0) > 0)
      .map((g) => ({
        group_id: g.id,
        group_name: g.group_name,
        chit_amount: round2(g.chit_amount),
        status: g.chits_group_status,
        status_label: STATUS[g.chits_group_status] || 'Unknown',
        fdr_number: g.fdr_number || '',
        fdr_type: g.fdr_type || '',
        fdr_date: g.fdr_date || null,
        fdr_amount: round2(g.fdr_amount),
        months: g.no_of_months || null,
        roi_per_year: g.roi_per_year != null ? Number(g.roi_per_year) : null,
        maturity_date: g.maturity_date || null,
        maturity_amount: round2(g.fdr_mat_amt),
        bank_name: g.bank_name || '',
        bank_branch: g.bank_branch || '',
        release_due: Number(g.chits_group_status) === 2,
      }));
    const sum = (k) => round2(rows.reduce((s, r) => s + (r[k] || 0), 0));
    return {
      summary: {
        fdrs: rows.length,
        fdr_amount: sum('fdr_amount'),
        maturity_amount: sum('maturity_amount'),
        release_due: rows.filter((r) => r.release_due).length,
        groups_without_fdr: groups.length - rows.length,
      },
      rows,
    };
  }

  /**
   * Each stored agent target against what the agent actually did in the same
   * period. The measure is stated per row, because the two agent types are
   * judged differently:
   *   collection agent (18) — collections the office verified in the period
   *   business agent (16)   — chit value of members they enrolled in the period
   */
  async getAgentTargetReport({ from_date, to_date, company_id }) {
    const round2 = (n) => parseFloat(Number(n || 0).toFixed(2));
    const where = { company_id };
    // Targets whose period overlaps the one asked for.
    if (from_date) where.to_date = { [Op.gte]: from_date };
    if (to_date) where.from_date = { [Op.lte]: to_date };

    const targets = await AgentTargetEntry.findAll({ where, order: [['from_date', 'ASC']] });
    const agentIds = [...new Set(targets.map((t) => t.agent_id))];
    const agents = agentIds.length
      ? await Member.findAll({ where: { id: { [Op.in]: agentIds } }, attributes: ['id', 'name', 'member_id'] })
      : [];
    const agentById = agents.reduce((acc, a) => { acc[a.id] = a; return acc; }, {});

    const rows = [];
    for (const t of targets) {
      const start = t.from_date;
      const end = t.to_date;
      const type = Number(t.agent_type_id);
      let achieved = 0;
      let measure = '';

      if (type === 18) {
        measure = 'Verified collections';
        const subs = await CollectionAgentAmount.findAll({
          where: {
            collection_agent_id: t.agent_id,
            status: 2,
            confirm_date: { [Op.between]: [`${start} 00:00:00`, `${end} 23:59:59`] },
          },
          attributes: ['received_amount'],
        });
        achieved = subs.reduce((s, x) => s + (parseFloat(x.received_amount) || 0), 0);
      } else if (type === 16) {
        measure = 'Chit value enrolled';
        const enrolled = await Enrollment.findAll({
          where: { company_id, business_agent_id: t.agent_id, delete_status: 0, enrollment_date: { [Op.between]: [start, end] } },
          include: [{ model: ChitsGroup, as: 'group', attributes: ['chit_amount'] }],
        });
        achieved = enrolled.reduce((s, e) => s + (parseFloat(e.group && e.group.chit_amount) || 0), 0);
      }

      const target = parseFloat(t.target_amount) || 0;
      const a = agentById[t.agent_id];
      rows.push({
        id: t.id,
        agent_id: t.agent_id,
        agent_name: a ? a.name : '',
        agent_code: a ? a.member_id : '',
        agent_type: type === 16 ? 'Business Agent' : type === 18 ? 'Collection Agent' : 'Agent',
        from_date: start,
        to_date: end,
        target: round2(target),
        achieved: round2(achieved),
        measure,
        shortfall: round2(Math.max(0, target - achieved)),
        percent: target > 0 ? Math.round((achieved / target) * 1000) / 10 : null,
      });
    }
    return { count: rows.length, rows };
  }

  /**
   * Member advances: money received ahead of dues, and how it was used against
   * instalments later. Balances are as stored on each advance.
   */
  async getAdvanceRegister({ from_date, to_date, company_id }) {
    const round2 = (n) => parseFloat(Number(n || 0).toFixed(2));
    const inRange = (d) => (!from_date || String(d) >= from_date) && (!to_date || String(d).slice(0, 10) <= to_date);

    const advances = await MemberAdvance.findAll({ where: { company_id }, order: [['date', 'ASC'], ['id', 'ASC']] });
    const memberIds = [...new Set(advances.map((a) => a.member_id))];
    const members = memberIds.length
      ? await Member.findAll({ where: { id: { [Op.in]: memberIds } }, attributes: ['id', 'name', 'member_id'] })
      : [];
    const memberById = members.reduce((acc, m) => { acc[m.id] = m; return acc; }, {});

    const applied = advances.length
      ? await CustomerPayment.findAll({
          where: { member_advance_id: { [Op.in]: advances.map((a) => a.id) }, payment_status: 1 },
          include: [{ model: ChitsInstallment, as: 'installment', attributes: ['installment_no'] }],
        })
      : [];

    const rows = [];
    advances.forEach((a) => {
      const m = memberById[a.member_id];
      const date = a.date || a.createdAt;
      if (inRange(date)) {
        rows.push({
          key: `in-${a.id}`, date, kind: 'Received', member_name: m ? m.name : '', member_code: m ? m.member_id : '',
          particulars: a.narration || (a.collection_agent_amount_id ? 'Excess from agent collection' : 'Advance received'),
          received: round2(a.amount), adjusted: 0,
        });
      }
    });
    applied.forEach((p) => {
      const a = advances.find((x) => x.id === p.member_advance_id);
      const m = a ? memberById[a.member_id] : null;
      if (!inRange(p.payment_date)) return;
      rows.push({
        key: `out-${p.id}`, date: p.payment_date, kind: 'Adjusted', member_name: m ? m.name : '', member_code: m ? m.member_id : '',
        particulars: `Applied to instalment ${p.installment ? p.installment.installment_no : ''} — receipt ${p.receipt_number || ''}`.trim(),
        received: 0, adjusted: round2((parseFloat(p.received_amount) || 0) + (parseFloat(p.penalty_paid) || 0)),
      });
    });
    rows.sort((x, y) => String(x.date).localeCompare(String(y.date)));

    return {
      summary: {
        received: round2(rows.reduce((s, r) => s + r.received, 0)),
        adjusted: round2(rows.reduce((s, r) => s + r.adjusted, 0)),
        balance_now: round2(advances.reduce((s, a) => s + (parseFloat(a.balance) || 0), 0)),
      },
      rows,
    };
  }

  /**
   * One group, one line per ticket: what has fallen due, what has been paid
   * against it, and the balance. Same as-on rule as the outstanding reports.
   */
  async getSubscriberLedger({ group_id, as_on_date, company_id }) {
    const asOn = as_on_date || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const round2 = (n) => parseFloat(Number(n || 0).toFixed(2));
    const enrollments = await Enrollment.findAll({
      where: { company_id, group_id, delete_status: 0 },
      include: [{ model: Member, as: 'subscriber', attributes: ['id', 'name', 'member_id', 'mobile_number'] }],
      order: [['group_position_number', 'ASC']],
    });
    if (enrollments.length === 0) return { as_on_date: asOn, summary: { due: 0, paid: 0, balance: 0 }, rows: [] };

    const installments = await ChitsInstallment.findAll({ where: { enrollment_id: { [Op.in]: enrollments.map((e) => e.id) } } });
    const payments = installments.length
      ? await CustomerPayment.findAll({
          where: { chits_installment_id: { [Op.in]: installments.map((i) => i.id) }, payment_status: 1 },
          attributes: ['chits_installment_id', 'received_amount', 'penalty_paid'],
        })
      : [];
    const prizedIds = await prizedTicketIds(enrollments);
    const holderNames = await holderNamesByEnrollment(enrollments.map((e) => e.id));

    const rows = enrollments.map((e) => {
      const mine = installments.filter((i) => i.enrollment_id === e.id);
      const ids = new Set(mine.map((i) => i.id));
      const due = mine.filter((i) => String(i.due_date) <= asOn).reduce((s, i) => s + (parseFloat(i.payable_amount) || 0), 0);
      const pays = payments.filter((p) => ids.has(p.chits_installment_id));
      const paid = pays.reduce((s, p) => s + (parseFloat(p.received_amount) || 0), 0);
      const penalty = pays.reduce((s, p) => s + (parseFloat(p.penalty_paid) || 0), 0);
      return {
        enrollment_id: e.id,
        ticket_number: e.group_position_number,
        member_name: holderNames[e.id] || (e.subscriber ? e.subscriber.name : ''),
        member_code: e.subscriber ? e.subscriber.member_id : '',
        mobile_number: e.subscriber ? e.subscriber.mobile_number || '' : '',
        is_prized: prizedIds.has(e.id),
        installments_due: mine.filter((i) => String(i.due_date) <= asOn).length,
        due: round2(due),
        paid: round2(paid),
        penalty_paid: round2(penalty),
        balance: round2(due - paid),
      };
    });
    const sum = (k) => round2(rows.reduce((s, r) => s + r[k], 0));
    return { as_on_date: asOn, summary: { due: sum('due'), paid: sum('paid'), balance: sum('balance') }, rows };
  }


  /** Chit groups for a picker: id and name only. */
  async getGroupOptions({ company_id }) {
    const groups = await ChitsGroup.findAll({
      where: { company_id, is_deleted_status: 0 },
      attributes: ['id', 'group_name', 'chits_group_status'],
      order: [['group_name', 'ASC']],
    });
    return groups.map((g) => ({ id: g.id, group_name: g.group_name, status: g.chits_group_status }));
  }

  /** Members for a picker: id, name, code and what they were introduced as (to tell agents apart). */
  async getMemberOptions({ company_id }) {
    const members = await Member.findAll({
      where: { company_id, is_deleted_status: 0 },
      attributes: ['id', 'name', 'member_id', 'introduced_as', 'is_verified', 'type'],
      order: [['name', 'ASC']],
    });
    const asArray = (v) => {
      if (Array.isArray(v)) return v.map(Number);
      if (typeof v === 'string') { try { return JSON.parse(v).map(Number); } catch { return [Number(v)].filter(Boolean); } }
      return v != null ? [Number(v)] : [];
    };
    // is_verified and type are additive keys: the enrollment and agent forms need them from this uncapped lookup
    // (member/get-all pages by 20, so their pickers listed only the first 20 members).
    return members.map((m) => ({ id: m.id, name: m.name, member_code: m.member_id, introduced_as: asArray(m.introduced_as), is_verified: !!m.is_verified, type: m.type }));
  }

  async getAreaOptions({ company_id }) {
    const areas = await Area.findAll({
      where: { company_id, is_deleted_status: 0 },
      attributes: ['id', 'area_name', 'route_id'],
      order: [['area_name', 'ASC']],
    });
    return areas.map((a) => ({ id: a.id, name: a.area_name, route_id: a.route_id }));
  }

  async getRouteOptions({ company_id }) {
    const routes = await Route.findAll({
      where: { company_id, is_deleted_status: 0 },
      attributes: ['id', 'route_name'],
      order: [['route_name', 'ASC']],
    });
    return routes.map((r) => ({ id: r.id, name: r.route_name }));
  }

  /** Cities for a picker: all active company cities (city/get-all defaults to 10 per page). */
  async getCityOptions({ company_id }) {
    if (!company_id) return [];
    const cities = await City.findAll({
      where: { company_id, is_deleted_status: 0 },
      attributes: ['id', 'city_name'],
      order: [['city_name', 'ASC']],
    });
    return cities.map((c) => ({ id: c.id, name: c.city_name }));
  }
}

module.exports = new ReportService();
