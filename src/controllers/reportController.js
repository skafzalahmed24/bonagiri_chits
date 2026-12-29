const reportService = require('../services/reportService');
const { errorText } = require('../utils/errorText');
const { staffCanView } = require('../utils/authHelpers');
const { resolveCompanyIdForAuth } = require('../services/adminService');

exports.getDayReport = async (req, res) => {
  try {
    const params = {
      date: req.body.date,
      company_id: await resolveCompanyIdForAuth(req.user),
    };
    const data = await reportService.getDayReport(params);
    res.json({ status: true, message: 'Day report generated successfully', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getCbInflowReport = async (req, res) => {
  try {
    const params = {
      from_date: req.body.from_date,
      to_date: req.body.to_date,
      agent_id: req.body.agent_id,
      company_id: await resolveCompanyIdForAuth(req.user),
    };
    const data = await reportService.getCbInflowReport(params);
    res.json({ status: true, message: 'CB Inflow report generated successfully', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getAccountBookReport = async (req, res) => {
  try {
    const company_id = await resolveCompanyIdForAuth(req.user);

    if (req.user.role === 'staff') {
      const { PaymentAccount } = require('../models');
      const account = await PaymentAccount.findOne({ where: { id: req.body.account_id, company_id } });
      if (!account) return res.json({ status: false, message: 'Account not found' });

      if (account.account_type === 'CASH' && !staffCanView(req.user.permissions, 'R_CASH_BOOK')) {
        return res.json({ status: false, message: "You don't have permission to access CASH book" });
      }
      if (account.account_type !== 'CASH' && !staffCanView(req.user.permissions, 'R_BANK_BOOK')) {
        return res.json({ status: false, message: "You don't have permission to access BANK/UPI book" });
      }
    }

    const params = {
      account_id: req.body.account_id,
      from_date: req.body.from_date,
      to_date: req.body.to_date,
      company_id,
    };
    const data = await reportService.getAccountBookReport(params);
    res.json({ status: true, message: 'Account Book report generated successfully', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getDayBookReport = async (req, res) => {
  try {
    const params = {
      from_date: req.body.from_date,
      to_date: req.body.to_date,
      company_id: await resolveCompanyIdForAuth(req.user),
    };
    const data = await reportService.getDayBookReport(params);
    res.json({ status: true, message: 'Day Book report generated successfully', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getAgentFloatReport = async (req, res) => {
  try {
    const params = {
      as_on_date: req.body.as_on_date,
      agent_id: req.body.agent_id,
      company_id: await resolveCompanyIdForAuth(req.user),
    };
    const data = await reportService.getAgentFloatReport(params);
    res.json({ status: true, message: 'Agent Float report generated successfully', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getOutstandingReport = async (req, res) => {
  try {
    // Sheet row 136: a report date in the future would add instalments that are not due yet, so it stops at today
    // (the business date). Only here: other callers of the service pass their own cut-off date.
    const today = new Date(await require('../services/systemSettingsService').getBusinessDate()).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const asked = req.body.as_on_date ? String(req.body.as_on_date).slice(0, 10) : null;
    const params = {
      as_on_date: asked && asked > today ? today : req.body.as_on_date,
      group_by: req.body.group_by,
      group_id: req.body.group_id,
      agent_id: req.body.agent_id,
      area_id: req.body.area_id,
      route_id: req.body.route_id,
      group_status: req.body.group_status,
      subscriber_type: req.body.subscriber_type,
      collection_agent_id: req.body.collection_agent_id,
      business_agent_id: req.body.business_agent_id,
      last_auction: req.body.last_auction,
      installments_range: req.body.installments_range,
      company_id: await resolveCompanyIdForAuth(req.user),
    };
    const data = await reportService.getOutstandingReport(params);
    res.json({ status: true, message: 'Outstanding report generated successfully', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getStatutoryFormContext = async (req, res) => {
  try {
    const params = {
      group_id: req.body.group_id,
      report_date: req.body.report_date,
      charge_amount: req.body.charge_amount,
      company_id: await resolveCompanyIdForAuth(req.user),
    };
    const data = await reportService.getStatutoryFormContext(params);
    res.json({ status: true, message: 'Form details retrieved successfully', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getNoticeData = async (req, res) => {
  try {
    const params = {
      group_id: req.body.group_id,
      ticket_from: req.body.ticket_from,
      ticket_to: req.body.ticket_to,
      notice_date: req.body.notice_date,
      default_months: req.body.default_months,
      incidental_charges: req.body.incidental_charges,
      company_id: await resolveCompanyIdForAuth(req.user),
    };
    const data = await reportService.getNoticeData(params);
    res.json({ status: true, message: 'Notice data generated successfully', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getAuctionRegister = async (req, res) => {
  try {
    const params = {
      from_date: req.body.from_date,
      to_date: req.body.to_date,
      group_id: req.body.group_id,
      company_id: await resolveCompanyIdForAuth(req.user),
    };
    const data = await reportService.getAuctionRegister(params);
    res.json({ status: true, message: 'Auction register generated successfully', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getCollectionRegister = async (req, res) => {
  try {
    const params = {
      from_date: req.body.from_date,
      to_date: req.body.to_date,
      group_id: req.body.group_id,
      payment_mode: req.body.payment_mode,
      company_id: await resolveCompanyIdForAuth(req.user),
    };
    const data = await reportService.getCollectionRegister(params);
    res.json({ status: true, message: 'Collection register generated successfully', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getSubscriberRegister = async (req, res) => {
  try {
    const data = await reportService.getSubscriberRegister({
      group_id: req.body.group_id,
      company_id: await resolveCompanyIdForAuth(req.user),
    });
    res.json({ status: true, message: 'Subscriber register generated successfully', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getRepeatedPersons = async (req, res) => {
  try {
    const data = await reportService.getRepeatedPersons({
      match: req.body.match === 'name' ? 'name' : 'mobile',
      company_id: await resolveCompanyIdForAuth(req.user),
    });
    res.json({ status: true, message: 'Repeated persons found', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getMemberAccount = async (req, res) => {
  try {
    const data = await reportService.getMemberAccount({
      member_id: req.body.member_id,
      enrollment_ids: req.body.enrollment_ids,
      as_on_date: req.body.as_on_date,
      company_id: await resolveCompanyIdForAuth(req.user),
    });
    res.json({ status: true, message: 'Member account generated successfully', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getAccountCopy = async (req, res) => {
  try {
    const data = await reportService.getAccountCopy({
      member_id: req.body.member_id,
      enrollment_id: req.body.enrollment_id,
      as_on_date: req.body.as_on_date,
      company_id: await resolveCompanyIdForAuth(req.user),
    });
    res.json({ status: true, message: 'Account copy generated successfully', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getFdrStatement = async (req, res) => {
  try {
    const data = await reportService.getFdrStatement({
      company_id: await resolveCompanyIdForAuth(req.user),
    });
    res.json({ status: true, message: 'FDR statement generated successfully', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getAgentTargetReport = async (req, res) => {
  try {
    const data = await reportService.getAgentTargetReport({
      from_date: req.body.from_date,
      to_date: req.body.to_date,
      company_id: await resolveCompanyIdForAuth(req.user),
    });
    res.json({ status: true, message: 'Agent target report generated successfully', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getAdvanceRegister = async (req, res) => {
  try {
    const data = await reportService.getAdvanceRegister({
      from_date: req.body.from_date,
      to_date: req.body.to_date,
      company_id: await resolveCompanyIdForAuth(req.user),
    });
    res.json({ status: true, message: 'Advance register generated successfully', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getSubscriberLedger = async (req, res) => {
  try {
    const data = await reportService.getSubscriberLedger({
      group_id: req.body.group_id,
      as_on_date: req.body.as_on_date,
      company_id: await resolveCompanyIdForAuth(req.user),
    });
    res.json({ status: true, message: 'Subscriber ledger generated successfully', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getGroupOptions = async (req, res) => {
  try {
    const data = await reportService.getGroupOptions({ company_id: await resolveCompanyIdForAuth(req.user) });
    res.json({ status: true, message: 'Groups retrieved', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getMemberOptions = async (req, res) => {
  try {
    const data = await reportService.getMemberOptions({ company_id: await resolveCompanyIdForAuth(req.user) });
    res.json({ status: true, message: 'Members retrieved', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getAreaOptions = async (req, res) => {
  try {
    const data = await reportService.getAreaOptions({ company_id: await resolveCompanyIdForAuth(req.user) });
    res.json({ status: true, message: 'Areas retrieved', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getRouteOptions = async (req, res) => {
  try {
    const data = await reportService.getRouteOptions({ company_id: await resolveCompanyIdForAuth(req.user) });
    res.json({ status: true, message: 'Routes retrieved', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};

exports.getCityOptions = async (req, res) => {
  try {
    const data = await reportService.getCityOptions({ company_id: await resolveCompanyIdForAuth(req.user) });
    res.json({ status: true, message: 'Cities retrieved', data });
  } catch (error) {
    res.json({ status: false, message: errorText(error) });
  }
};
