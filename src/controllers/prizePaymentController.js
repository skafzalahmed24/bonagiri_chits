const prizePaymentService = require('../services/prizePaymentService');
const { errorText } = require('../utils/errorText');
const adminService = require('../services/adminService');
const { successResponse, errorResponse } = require('../utils/responseHelper');
const statusCodes = require('../utils/statusCodes');

async function ticketSearch(req, res) {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    const result = await prizePaymentService.ticketSearch({ ...req.body, companyId });
    return successResponse(res, statusCodes.OK, 'Success', result);
  } catch (error) {
    return errorResponse(res, statusCodes.BAD_REQUEST, errorText(error));
  }
}

async function getPosition(req, res) {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    const result = await prizePaymentService.getPosition({ ...req.body, companyId });
    return successResponse(res, statusCodes.OK, 'Success', result);
  } catch (error) {
    return errorResponse(res, statusCodes.BAD_REQUEST, errorText(error));
  }
}

async function advancePosition(req, res) {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    const result = await prizePaymentService.advancePositionEndpoint({ ...req.body, companyId });
    return successResponse(res, statusCodes.OK, 'Success', result);
  } catch (error) {
    return errorResponse(res, statusCodes.BAD_REQUEST, errorText(error));
  }
}

async function storeOrUpdate(req, res) {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    const result = await prizePaymentService.storeOrUpdate({ ...req.body, companyId, user: req.user });
    return successResponse(res, statusCodes.OK, 'Success', result);
  } catch (error) {
    return res.status(statusCodes.BAD_REQUEST).json({ status: 0, message: errorText(error), code: error.code });
  }
}

// Split bid payment (sheet row 42): the cash part and the cheque part are saved together or not at all.
async function storeSplit(req, res) {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    const result = await prizePaymentService.storeSplit({ ...req.body, companyId, user: req.user });
    return successResponse(res, statusCodes.OK, 'Success', result);
  } catch (error) {
    return res.status(statusCodes.BAD_REQUEST).json({ status: 0, message: errorText(error), code: error.code });
  }
}

async function getAll(req, res) {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    const result = await prizePaymentService.getAll({ ...req.body, companyId });
    return successResponse(res, statusCodes.OK, 'Success', result);
  } catch (error) {
    return errorResponse(res, statusCodes.BAD_REQUEST, errorText(error));
  }
}

async function getById(req, res) {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    const result = await prizePaymentService.getById({ ...req.body, companyId });
    return successResponse(res, statusCodes.OK, 'Success', result);
  } catch (error) {
    return errorResponse(res, statusCodes.BAD_REQUEST, errorText(error));
  }
}

async function deletePayment(req, res) {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    await prizePaymentService.deletePayment({ ...req.body, companyId, user: req.user });
    return successResponse(res, statusCodes.OK, 'Deleted successfully');
  } catch (error) {
    return res.status(statusCodes.BAD_REQUEST).json({ status: 0, message: errorText(error), code: error.code });
  }
}

async function payableList(req, res) {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    const result = await prizePaymentService.payableList({ ...req.body, companyId });
    return successResponse(res, statusCodes.OK, 'Success', result);
  } catch (error) {
    return errorResponse(res, statusCodes.BAD_REQUEST, errorText(error));
  }
}

async function applyToDues(req, res) {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    await prizePaymentService.applyToDues({ ...req.body, companyId, user: req.user });
    return successResponse(res, statusCodes.OK, 'Applied successfully');
  } catch (error) {
    return errorResponse(res, statusCodes.BAD_REQUEST, errorText(error));
  }
}

// Bid Payment: what the winner owes on every ticket, for "Adjust against dues" (sheet row 129).
async function memberDues(req, res) {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    const result = await prizePaymentService.memberDues({ companyId, auction_id: req.body.auction_id });
    return successResponse(res, statusCodes.OK, 'Dues retrieved', result);
  } catch (error) {
    return errorResponse(res, statusCodes.BAD_REQUEST, errorText(error));
  }
}

// Bid Payment "Adjust against dues" (sheet row 129).
async function adjustDues(req, res) {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    const result = await prizePaymentService.adjustDues({ ...req.body, companyId, user: req.user });
    return successResponse(res, statusCodes.OK, 'Adjusted against the dues', result);
  } catch (error) {
    return res.status(statusCodes.BAD_REQUEST).json({ status: 0, message: errorText(error), code: error.code });
  }
}

async function advanceToDues(req, res) {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    await prizePaymentService.advanceToDues({ ...req.body, companyId, user: req.user });
    return successResponse(res, statusCodes.OK, 'Applied successfully');
  } catch (error) {
    return errorResponse(res, statusCodes.BAD_REQUEST, errorText(error));
  }
}

async function reverseAdjustment(req, res) {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    await prizePaymentService.reverseAdjustment({ ...req.body, companyId, user: req.user });
    return successResponse(res, statusCodes.OK, 'Reversed successfully');
  } catch (error) {
    return errorResponse(res, statusCodes.BAD_REQUEST, errorText(error));
  }
}

async function registerReport(req, res) {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    const result = await prizePaymentService.registerReport({ ...req.body, companyId });
    return successResponse(res, statusCodes.OK, 'Success', result);
  } catch (error) {
    return errorResponse(res, statusCodes.BAD_REQUEST, errorText(error));
  }
}

module.exports = {
  registerReport,
  ticketSearch,
  getPosition,
  advancePosition,
  storeOrUpdate,
  storeSplit,
  getAll,
  getById,
  deletePayment,
  payableList,
  applyToDues,
  adjustDues,
  memberDues,
  advanceToDues,
  reverseAdjustment
};
