const adminService = require('../services/adminService');
const memberReportService = require('../services/memberReportService');
const adminNotificationService = require('../services/adminNotificationService');
const twilioService = require('../services/twilioService');
const { errorResponse, successResponse } = require('../utils/responseHelper');
const statusCodes = require('../utils/statusCodes');
const { getBaseUrl } = require('../utils/fileHelper');

const loginAdmin = async (req, res) => {
  try {
    const { email, password } = req.body;
    return await adminService.loginAdminService(res, email, password);
  } catch (error) {
    console.error('Error in adminLogin:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateCompanyRegistraction = async (req, res) => {
  try {
    return await adminService.storeOrUpdateCompanyService(res, req.body);
  } catch (error) {
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllCompanyDetails = async (req, res) => {
  try {
    const { min, max } = req.body || {};
    return await adminService.getAllCompanyDetailsService(res, min, max);
  } catch (error) {
    console.error('Error in getAllCompanyDetails:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteCompany = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.deleteCompanyService(res, id, companyId);
  } catch (error) {
    console.error('Error in deleteCompany:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const loginCompany = async (req, res) => {
  try {
    const { user_code, company_password, type, fcm_token, device_token, fcmToken, deviceToken, push_token, pushToken, token, device_id, device_unique_id, platform_type, device_details } = req.body;
    const resolvedToken = fcm_token || device_token || fcmToken || deviceToken || push_token || pushToken || token || null;
    const deviceInfo = { fcm_token: resolvedToken, device_id, device_unique_id, platform_type, device_details };
    return await adminService.loginCompanyService(res, user_code, company_password, type, deviceInfo);
  } catch (error) {
    console.error('Error in loginCompany:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const forgotPassword = async (req, res) => {
  try {
    const { user_code, type } = req.body;
    return await adminService.forgotPasswordService(res, user_code, type);
  } catch (error) {
    console.error('Error in forgotPassword:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const resendOtp = async (req, res) => {
  try {
    const { user_code, type } = req.body;
    return await adminService.resendOtpService(res, user_code, type);
  } catch (error) {
    console.error('Error in resendOtp:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};


const verifyOtp = async (req, res) => {
  try {
    const { user_code, type, otp } = req.body;
    return await adminService.verifyOtpService(res, user_code, type, otp);
  } catch (error) {
    console.error('Error in verifyOtp:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const resetPassword = async (req, res) => {
  try {
    const { user_code, type, password, reset_token } = req.body;
    return await adminService.resetPasswordService(res, user_code, type, password, reset_token);
  } catch (error) {
    console.error('Error in resetPassword:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const refreshToken = async (req, res) => {
  try {
    const { refresh_token } = req.body;
    return await adminService.refreshTokenService(res, refresh_token);
  } catch (error) {
    console.error('Error in refreshToken:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateMember = async (req, res) => {
  try {
    const data = { ...req.body };
    const authCompanyId = await adminService.resolveCompanyIdForAuth(req.user);
    if (authCompanyId) {
      data.company_id = authCompanyId;
    }
    return await adminService.storeOrUpdateMemberService(res, data);
  } catch (error) {
    console.error('Error in storeOrUpdateMember:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllMemberDetails = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { introduced_as, min, max, search, from_date, to_date, verification_status, is_verified } = req.body || {};
    return await adminService.getAllMemberDetailsService(res, comp_id, introduced_as, min, max, search, from_date, to_date, verification_status ?? is_verified);
  } catch (error) {
    console.error('Error in getAllMemberDetails:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getMember360Report = async (req, res) => {
  try {
    const { member_id } = req.body;
    const companyId = await adminService.resolveCompanyIdForAssociation(req.user, req.body);
    return await memberReportService.getMember360ReportService(res, companyId, member_id);
  } catch (error) {
    console.error('Error in getMember360Report:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteMember = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.deleteMemberService(res, id, companyId);
  } catch (error) {
    console.error('Error in deleteMember:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const uploadDocument = async (req, res) => {
  try {
    const { type } = req.body;
    const files = req.files;

    if (!files || files.length === 0) {
      return errorResponse(res, statusCodes.BAD_REQUEST, 'No documents uploaded');
    }

    if (String(type) === '1' && files.length > 1) {
      return errorResponse(res, statusCodes.BAD_REQUEST, 'Only one document is allowed for type 1');
    }

    const filePaths = files.map(file => `/uploads/${file.filename}`);

    return successResponse(res, statusCodes.OK, 'Documents uploaded successfully', {
      file_paths: filePaths
    });
  } catch (error) {
    console.error('Error in uploadDocument:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, error.message || 'Internal server error');
  }
};

const storeOrUpdateRoute = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.storeOrUpdateRouteService(res, comp_id, req.body);
  } catch (error) {
    console.error('Error in storeOrUpdateRoute:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllRouteDetails = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { min, max, search } = req.body || {};
    return await adminService.getAllRouteDetailsService(res, comp_id, min, max, search);
  } catch (error) {
    console.error('Error in getAllRouteDetails:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteRoute = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.deleteRouteService(res, id, companyId);
  } catch (error) {
    console.error('Error in deleteRoute:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateArea = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.storeOrUpdateAreaService(res, comp_id, req.body);
  } catch (error) {
    console.error('Error in storeOrUpdateArea:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllAreaDetails = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { min, max, search } = req.body || {};
    return await adminService.getAllAreaDetailsService(res, comp_id, min, max, search);
  } catch (error) {
    console.error('Error in getAllAreaDetails:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteArea = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.deleteAreaService(res, id, companyId);
  } catch (error) {
    console.error('Error in deleteArea:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateChitsGroup = async (req, res) => {
  try {
    const data = { ...req.body };

    // company_id always comes from the token (company admin AND staff), never from the body.
    // Fail closed when it cannot be resolved (L13).
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    if (!companyId) {
      return errorResponse(res, statusCodes.FORBIDDEN, 'Company could not be determined for this account');
    }
    data.company_id = companyId;
    return await adminService.storeOrUpdateChitsGroupService(res, data);
  } catch (error) {
    console.error('Error in storeOrUpdateChitsGroup:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllChitsGroupDetails = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { min, max, search, enrollment_status, not_status, chits_group_status, from_date, to_date, sort } = req.body || {};
    return await adminService.getAllChitsGroupDetailsService(res, comp_id, min, max, search, enrollment_status, not_status, chits_group_status, from_date, to_date, sort);
  } catch (error) {
    console.error('Error in getAllChitsGroupDetails:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteChitsGroup = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.deleteChitsGroupService(res, id, companyId);
  } catch (error) {
    console.error('Error in deleteChitsGroup:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const updateChitsGroupStatus = async (req, res) => {
  try {
    const { id, chits_group_status } = req.body || {};
    return await adminService.updateChitsGroupStatusService(res, id, chits_group_status);
  } catch (error) {
    console.error('Error in updateChitsGroupStatus:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const checkChitsGroupCapacity = async (req, res) => {
  try {
    const { id } = req.body || req.params || {};
    return await adminService.checkChitsGroupCapacityService(res, id, await adminService.resolveCompanyIdForAuth(req.user));
  } catch (error) {
    console.error('Error in checkChitsGroupCapacity:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const importLocations = async (req, res) => {
  try {
    return await adminService.importLocationsService(res);
  } catch (error) {
    console.error('Error in importLocations:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getCountriesList = async (req, res) => {
  try {
    const { search } = req.body || {};
    return await adminService.getCountriesListService(res, search);
  } catch (error) {
    console.error('Error in getCountriesList:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getStatesList = async (req, res) => {
  try {
    const { country_id, search } = req.body || {};
    return await adminService.getStatesListService(res, country_id, search);
  } catch (error) {
    console.error('Error in getStatesList:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateDistrict = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.storeOrUpdateDistrictService(res, comp_id, req.body);
  } catch (error) {
    console.error('Error in storeOrUpdateDistrict:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllDistrictDetails = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { min, max, search } = req.body || {};
    return await adminService.getAllDistrictDetailsService(res, comp_id, min, max, search);
  } catch (error) {
    console.error('Error in getAllDistrictDetails:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateCity = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.storeOrUpdateCityService(res, comp_id, req.body);
  } catch (error) {
    console.error('Error in storeOrUpdateCity:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllCityDetails = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { min, max, search } = req.body || {};
    return await adminService.getAllCityDetailsService(res, comp_id, min, max, search);
  } catch (error) {
    console.error('Error in getAllCityDetails:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteCity = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.deleteCityService(res, id, companyId);
  } catch (error) {
    console.error('Error in deleteCity:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const fetchStaticDropdown = async (req, res) => {
  try {
    const { type_id, search } = req.body || {};
    return await adminService.fetchStaticDropdownService(res, type_id, search);
  } catch (error) {
    console.error('Error in fetchStaticDropdown:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getDistrictsList = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { state_id, search } = req.body || {};
    return await adminService.getDistrictsListService(res, comp_id, state_id, search);
  } catch (error) {
    console.error('Error in getDistrictsList:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const lateJoinPreview = async (req, res) => {
  try {
    const data = { ...req.body };
    data.company_id = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.lateJoinPreviewService(res, data, req.user);
  } catch (error) {
    console.error('Error in lateJoinPreview:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateEnrollment = async (req, res) => {
  try {
    const data = { ...req.body };
    data.company_id = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.storeOrUpdateEnrollmentService(res, data);
  } catch (error) {
    console.error('Error in storeOrUpdateEnrollment:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const updateJointHolders = async (req, res) => {
  try {
    const data = { ...req.body };
    data.company_id = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.updateJointHoldersService(res, data);
  } catch (error) {
    console.error('Error in updateJointHolders:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllEnrollmentDetails = async (req, res) => {
  try {
    const authCompanyId = await adminService.resolveCompanyIdForAuth(req.user);
    const { company_id, min, max, search, from_date, to_date, month, year, group_id, business_agent_id, collection_agent_id, from_range, to_range } = req.body || {};
    const targetCompanyId = authCompanyId || company_id;
    return await adminService.getAllEnrollmentDetailsService(res, targetCompanyId, min, max, search, from_date, to_date, month, year, group_id, business_agent_id, collection_agent_id, from_range, to_range);
  } catch (error) {
    console.error('Error in getAllEnrollmentDetails:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getTopCollectionAgents = async (req, res) => {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.getTopCollectionAgentsService(res, companyId, req.body || {});
  } catch (error) {
    console.error('Error in getTopCollectionAgents:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getTopBusinessAgents = async (req, res) => {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.getTopBusinessAgentsService(res, companyId, req.body || {});
  } catch (error) {
    console.error('Error in getTopBusinessAgents:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getCommissionEarnedDetails = async (req, res) => {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.getCommissionEarnedDetailsService(res, companyId, req.body || {});
  } catch (error) {
    console.error('Error in getCommissionEarnedDetails:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getDividendDistributedDetails = async (req, res) => {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.getDividendDistributedDetailsService(res, companyId, req.body || {});
  } catch (error) {
    console.error('Error in getDividendDistributedDetails:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteEnrollment = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.deleteEnrollmentService(res, id, companyId);
  } catch (error) {
    console.error('Error in deleteEnrollment:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getPositionNumbers = async (req, res) => {
  try {
    const { group_id } = req.body || {};
    return await adminService.getPositionNumbersService(res, group_id);
  } catch (error) {
    console.error('Error in getPositionNumbers:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateUpcomingChit = async (req, res) => {
  try {
    return await adminService.storeOrUpdateUpcomingChitService(res, req.body);
  } catch (error) {
    console.error('Error in storeOrUpdateUpcomingChit:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllUpcomingChits = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { status, chit_date, min, max, search } = req.body || {};
    return await adminService.getAllUpcomingChitsService(res, comp_id, status, chit_date, min, max, search);
  } catch (error) {
    console.error('Error in getAllUpcomingChits:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteUpcomingChit = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.deleteUpcomingChitService(res, id, companyId);
  } catch (error) {
    console.error('Error in deleteUpcomingChit:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const updateFavorites = async (req, res) => {
  try {
    // Identity comes from the token (E2E-041); body user_id/type are ignored.
    const { is_favorites } = req.body || {};
    return await adminService.updateFavoritesService(res, req.user, is_favorites);
  } catch (error) {
    console.error('Error in updateFavorites:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getGroupMembers = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { group_id, min, max, filter_unwon } = req.body || {};
    return await adminService.getGroupMembersService(res, comp_id, group_id, min, max, filter_unwon);
  } catch (error) {
    console.error('Error in getGroupMembers:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateSuitFileInformation = async (req, res) => {
  try {
    const data = { ...req.body };
    if (req.user && req.user.role === 'company' && req.user.id) {
      data.company_id = req.user.id;
    }
    return await adminService.storeOrUpdateSuitFileInformationService(res, data);
  } catch (error) {
    console.error('Error in storeOrUpdateSuitFileInformation:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllSuitFileInformation = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { group_id, subscriber_id, min, max, search } = req.body || {};
    return await adminService.getAllSuitFileInformationService(res, comp_id, group_id, subscriber_id, min, max, search);
  } catch (error) {
    console.error('Error in getAllSuitFileInformation:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteSuitFileInformation = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.deleteSuitFileInformationService(res, id, companyId);
  } catch (error) {
    console.error('Error in deleteSuitFileInformation:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateAuction = async (req, res) => {
  try {
    const data = { ...req.body };
    if (req.user && req.user.role === 'company' && req.user.id) {
      data.company_id = req.user.id;
    }
    return await adminService.storeOrUpdateAuctionService(res, data, req.user);
  } catch (error) {
    console.error('Error in storeOrUpdateAuction:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllAuctions = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { group_id, bidder_id, min, max, search, date_from, date_to, sort } = req.body || {};
    return await adminService.getAllAuctionsService(res, comp_id, group_id, bidder_id, min, max, search, { date_from, date_to, sort });
  } catch (error) {
    console.error('Error in getAllAuctions:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

// Auction Progress (tester sheet row 36): one row per chit group, read only, company from the token (never optional).
const getAuctionProgress = async (req, res) => {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    if (!companyId) return errorResponse(res, statusCodes.FORBIDDEN, 'Insufficient permissions');
    const { group_id, search } = req.body || {};
    const data = await require('../services/auctionProgressService').getAuctionProgress({
      companyId,
      groupId: group_id || null,
      search: search && String(search).trim() ? String(search).trim() : null,
    });
    return successResponse(res, statusCodes.OK, 'Auction progress retrieved successfully', data);
  } catch (error) {
    console.error('Error in getAuctionProgress:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

// Payout breakdown for an auction (tester sheet row 89): recipient, payment date, method, source account, deductions, net paid.
const getAuctionPayoutBreakdown = async (req, res) => {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    if (!companyId) return errorResponse(res, statusCodes.FORBIDDEN, 'Insufficient permissions');
    const { id } = req.body || {};
    const data = await require('../services/prizePaymentService').getAuctionPayoutBreakdown({
      companyId,
      auctionId: id,
    });
    return successResponse(res, statusCodes.OK, 'Auction payout breakdown retrieved successfully', data);
  } catch (error) {
    console.error('Error in getAuctionPayoutBreakdown:', error);
    if (error.message === 'Auction not found.') {
      return errorResponse(res, statusCodes.NOT_FOUND, error.message);
    }
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteAuction = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.deleteAuctionService(res, id, companyId);
  } catch (error) {
    console.error('Error in deleteAuction:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllSubcategories = async (req, res) => {
  try {
    const { category_id } = req.body;
    return await adminService.getAllSubcategoriesService(res, category_id);
  } catch (error) {
    console.error('Error in getAllSubcategories:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAgentByAgentType = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { agent_type_id, min, max, search } = req.body || {};
    return await adminService.getAgentByAgentTypeService(res, comp_id, agent_type_id, min, max, search);
  } catch (error) {
    console.error('Error in getAgentByAgentType:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAgentEnrollments = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { agent_type_id, agent_id, group_id, position, min, max, search } = req.body || {};
    return await adminService.getAgentEnrollmentsService(res, comp_id, agent_type_id, agent_id, group_id, position, min, max, search);
  } catch (error) {
    console.error('Error in getAgentEnrollments:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getFilteredMembersByGroupAndAgent = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { agent_type_id, agent_id, group_id, min, max } = req.body || {};
    return await adminService.getFilteredMembersByGroupAndAgentService(res, comp_id, agent_type_id, agent_id, group_id, min, max);
  } catch (error) {
    console.error('Error in getFilteredMembersByGroupAndAgent:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const transferAgentUpdate = async (req, res) => {
  try {
    const { member_id, agent_type_id, new_agent_id } = req.body || {};
    return await adminService.transferAgentUpdateService(res, member_id, agent_type_id, new_agent_id);
  } catch (error) {
    console.error('Error in transferAgentUpdate:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateAgentTargetEntry = async (req, res) => {
  try {
    const data = { ...req.body };
    if (req.user && req.user.role === 'company' && req.user.id) {
      data.company_id = req.user.id;
    }
    return await adminService.storeOrUpdateAgentTargetEntryService(res, data);
  } catch (error) {
    console.error('Error in storeOrUpdateAgentTargetEntry:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllAgentTargetEntry = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { agent_type_id, min, max, search } = req.body || {};
    return await adminService.getAllAgentTargetEntryService(res, comp_id, agent_type_id, min, max, search);
  } catch (error) {
    console.error('Error in getAllAgentTargetEntry:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getBusinessListUnderMembers = async (req, res) => {
  try {
    const { business_agent_id, min, max, member_id, search } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    const agentId = business_agent_id || null;
    return await adminService.getBusinessListUnderMembersService(res, agentId, min, max, member_id, companyId, search);
  } catch (error) {
    console.error('Error in getBusinessListUnderMembers:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllGroupUnderStaticLists = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { min, max, search } = req.body || {};
    return await adminService.getAllGroupUnderStaticListsService(res, comp_id, min, max, search);
  } catch (error) {
    console.error('Error in getAllGroupUnderStaticLists:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getCompanyById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    // The super admin opens any company; a company or its staff only their own.
    if (req.user.role !== 'superadmin' && String(id) !== String(companyId)) return errorResponse(res, statusCodes.NOT_FOUND, 'Company not found');
    return await adminService.getCompanyByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getCompanyById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getMemberById = async (req, res) => {
  try {
    const { id } = req.body || {};
    // A member-role token (members, collection agents, business agents) may read only its OWN profile.
    // The apps send the stored login id as a string; the token holds a number, so compare as strings.
    // Staff and company tokens are unchanged. Missing token id fails closed. Never 409 (apps log out on it).
    if (req.user?.role === 'member') {
      const ownId = req.user.id;
      if (ownId === undefined || ownId === null || String(id).trim() !== String(ownId)) {
        return errorResponse(res, statusCodes.FORBIDDEN, 'You can only view your own profile');
      }
    }
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getMemberByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getMemberById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getRouteById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getRouteByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getRouteById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAreaById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getAreaByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getAreaById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getChitsGroupById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getChitsGroupByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getChitsGroupById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getCountryById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getCountryByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getCountryById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getStateById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getStateByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getStateById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getDistrictById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getDistrictByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getDistrictById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getCityById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getCityByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getCityById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getEnrollmentById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getEnrollmentByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getEnrollmentById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getUpcomingChitById = async (req, res) => {
  // The body is already checked by the route (getByIdSchema)
  const companyId = await adminService.resolveCompanyIdForAuth(req.user);
  await adminService.getUpcomingChitByIdService(res, req.body.id, companyId);
};

// Staff Controllers
const storeOrUpdateStaff = async (req, res) => {
  try {
    return await adminService.storeOrUpdateStaffService(res, req.body, req.user);
  } catch (error) {
    console.error('Error in storeOrUpdateStaff:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllStaff = async (req, res) => {
  try {
    const { min, max, search } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.getAllStaffService(res, companyId, min, max, search);
  } catch (error) {
    console.error('Error in getAllStaff:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getStaffById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.getStaffByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getStaffById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteStaff = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.deleteStaffService(res, id, companyId, req.user);
  } catch (error) {
    console.error('Error in deleteStaff:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const staffChangePassword = async (req, res) => {
  try {
    const { member_id, new_password } = req.body;
    return await adminService.staffChangePasswordService(res, req.user, member_id, new_password);
  } catch (error) {
    console.error('Error in staffChangePassword:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

// Role Controllers
const storeOrUpdateRole = async (req, res) => {
  try {
    return await adminService.storeOrUpdateRoleService(res, req.body, req.user);
  } catch (error) {
    console.error('Error in storeOrUpdateRole:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllRole = async (req, res) => {
  try {
    const { min, max, search } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.getAllRoleService(res, companyId, min, max, search);
  } catch (error) {
    console.error('Error in getAllRole:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getRoleById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.getRoleByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getRoleById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteRole = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.deleteRoleService(res, id, companyId, req.user);
  } catch (error) {
    console.error('Error in deleteRole:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getSuitFileInformationById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getSuitFileInformationByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getSuitFileInformationById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAuctionById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getAuctionByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getAuctionById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateGroupUnderStaticList = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.storeOrUpdateGroupUnderStaticListService(res, comp_id, req.body);
  } catch (error) {
    console.error('Error in storeOrUpdateGroupUnderStaticList:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteGroupUnderStaticList = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.deleteGroupUnderStaticListService(res, id, companyId);
  } catch (error) {
    console.error('Error in deleteGroupUnderStaticList:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getGroupUnderStaticListById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getGroupUnderStaticListByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getGroupUnderStaticListById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateAccountCreationDetail = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const login_user_id = req.user ? req.user.id : null;
    return await adminService.storeOrUpdateAccountCreationDetailService(res, comp_id, login_user_id, req.body);
  } catch (error) {
    console.error('Error in storeOrUpdateAccountCreationDetail:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllAccountCreationDetails = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { min, max, search, account_group_id } = req.body || {};
    return await adminService.getAllAccountCreationDetailsService(res, comp_id, min, max, search, account_group_id);
  } catch (error) {
    console.error('Error in getAllAccountCreationDetails:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllAccountTree = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { group_under_id, search } = req.body || {};
    return await adminService.getAllAccountTreeService(res, comp_id, group_under_id, search);
  } catch (error) {
    console.error('Error in getAllAccountTree:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAccountCreationDetailById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getAccountCreationDetailByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getAccountCreationDetailById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteAccountCreationDetail = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.deleteAccountCreationDetailService(res, id, companyId);
  } catch (error) {
    console.error('Error in deleteAccountCreationDetail:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const bulkEditAccountCreationDetails = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const login_user_id = req.user ? req.user.id : null;
    const { accounts } = req.body || {};
    return await adminService.bulkEditAccountCreationDetailsService(res, comp_id, login_user_id, accounts);
  } catch (error) {
    console.error('Error in bulkEditAccountCreationDetails:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const changePassword = async (req, res) => {
  try {
    const { old_password, new_password } = req.body;
    return await adminService.changePasswordService(res, req.user, old_password, new_password);
  } catch (error) {
    console.error('Error in changePassword:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateContactUs = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const data = { ...req.body };
    if (comp_id) data.company_id = comp_id;
    return await adminService.storeOrUpdateContactUsService(res, data);
  } catch (error) {
    console.error('Error in storeOrUpdateContactUs:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllContactUs = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { min, max, search } = req.body || {};
    return await adminService.getAllContactUsService(res, comp_id, min, max, search);
  } catch (error) {
    console.error('Error in getAllContactUs:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getContactUsById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getContactUsByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getContactUsById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteContactUs = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.deleteContactUsService(res, id, companyId);
  } catch (error) {
    console.error('Error in deleteContactUs:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateFAQ = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const data = { ...req.body };
    if (comp_id) data.company_id = comp_id;
    return await adminService.storeOrUpdateFAQService(res, data);
  } catch (error) {
    console.error('Error in storeOrUpdateFAQ:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllFAQ = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { min, max, search } = req.body || {};
    return await adminService.getAllFAQService(res, comp_id, min, max, search);
  } catch (error) {
    console.error('Error in getAllFAQ:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getFAQById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getFAQByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getFAQById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteFAQ = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.deleteFAQService(res, id, companyId);
  } catch (error) {
    console.error('Error in deleteFAQ:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateTermsPrivacy = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { type, content } = req.body;
    return await adminService.storeOrUpdateTermsPrivacyService(res, comp_id, type, content);
  } catch (error) {
    console.error('Error in storeOrUpdateTermsPrivacy:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getTermsPrivacy = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { type } = req.body;
    return await adminService.getTermsPrivacyService(res, comp_id, type);
  } catch (error) {
    console.error('Error in getTermsPrivacy:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const logout = async (req, res) => {
  try {
    return await adminService.logoutService(req, res, req.user);
  } catch (error) {
    console.error('Error in logout:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateSelfChit = async (req, res) => {
  try {
    const data = { ...req.body };
    if (req.user && req.user.role === 'company' && req.user.id) {
      data.company_id = req.user.id;
    }
    return await adminService.storeOrUpdateSelfChitService(res, data);
  } catch (error) {
    console.error('Error in storeOrUpdateSelfChit:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllSelfChitDetails = async (req, res) => {
  try {
    const comp_id = await adminService.resolveCompanyIdForAuth(req.user);
    const { min, max } = req.body || {};
    return await adminService.getAllSelfChitDetailsService(res, comp_id, min, max);
  } catch (error) {
    console.error('Error in getAllSelfChitDetails:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getSelfChitById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getSelfChitByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getSelfChitById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteSelfChit = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.deleteSelfChitService(res, id, companyId);
  } catch (error) {
    console.error('Error in deleteSelfChit:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateConfigureBusinessAgentCommission = async (req, res) => {
  try {
    const data = { ...req.body };
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    if (companyId) {
      data.company_id = companyId;
    }
    return await adminService.storeOrUpdateConfigureBusinessAgentCommissionService(res, data, companyId);
  } catch (error) {
    console.error('Error in storeOrUpdateConfigureBusinessAgentCommission:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllConfigureBusinessAgentCommissions = async (req, res) => {
  try {
    const { min, max, group_id, business_agent_id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.getAllConfigureBusinessAgentCommissionsService(res, { group_id, business_agent_id }, min, max, companyId);
  } catch (error) {
    console.error('Error in getAllConfigureBusinessAgentCommissions:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getConfigureBusinessAgentCommissionById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getConfigureBusinessAgentCommissionByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getConfigureBusinessAgentCommissionById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteConfigureBusinessAgentCommission = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.deleteConfigureBusinessAgentCommissionService(res, id, companyId);
  } catch (error) {
    console.error('Error in deleteConfigureBusinessAgentCommission:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateHistoryBusinessAgent = async (req, res) => {
  try {
    const data = { ...req.body };
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.storeOrUpdateHistoryBusinessAgentService(res, data, companyId, req.user);
  } catch (error) {
    console.error('Error in storeOrUpdateHistoryBusinessAgent:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllCompanyHistoryBusinessAgents = async (req, res) => {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.getAllCompanyHistoryBusinessAgentsService(res, companyId, req.body || {});
  } catch (error) {
    console.error('Error in getAllCompanyHistoryBusinessAgents:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllHistoryBusinessAgents = async (req, res) => {
  try {
    const { configure_business_agent_id, min, max } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.getAllHistoryBusinessAgentsService(res, configure_business_agent_id, min, max, companyId);
  } catch (error) {
    console.error('Error in getAllHistoryBusinessAgents:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getHistoryBusinessAgentById = async (req, res) => {
  try {
    const { id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
      return await adminService.getHistoryBusinessAgentByIdService(res, id, companyId);
  } catch (error) {
    console.error('Error in getHistoryBusinessAgentById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteHistoryBusinessAgent = async (req, res) => {
  try {
    const { id, reason, override_reason } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.deleteHistoryBusinessAgentService(res, id, companyId, req.user, reason, override_reason);
  } catch (error) {
    console.error('Error in deleteHistoryBusinessAgent:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getBusinessAgentCommissionSummary = async (req, res) => {
  try {
    const { business_agent_id, min, max } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    const agentId = business_agent_id || null;
    return await adminService.getBusinessAgentCommissionSummaryService(res, agentId, min, max, companyId);
  } catch (error) {
    console.error('Error in getBusinessAgentCommissionSummary:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getBusinessAgentChitDetail = async (req, res) => {
  try {
    const { business_agent_id } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    const agentId = business_agent_id || null;
    return await adminService.getBusinessAgentChitDetailService(res, req.body, agentId, companyId);
  } catch (error) {
    console.error('Error in getBusinessAgentChitDetail:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getHistoryByGroupId = async (req, res) => {
  try {
    const { group_id, business_agent_id, min, max } = req.body || {};
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    const agentId = business_agent_id || null;
    return await adminService.getHistoryByGroupIdService(res, group_id, min, max, agentId, companyId);
  } catch (error) {
    console.error('Error in getHistoryByGroupId:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const updateCollectionSubmissionStatus = async (req, res) => {
  try {
    const { id, status, account_id } = req.body;
    return await adminService.updateCollectionSubmissionStatusService(res, id, status, account_id, req.user);
  } catch (error) {
    console.error('Error in updateCollectionSubmissionStatus:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAdvancesByMember = async (req, res) => {
  try {
    const { member_id } = req.body;
    return await adminService.getAdvancesByMemberService(res, member_id, req.user);
  } catch (error) {
    console.error('Error in getAdvancesByMember:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const applyAdvance = async (req, res) => {
  try {
    const { member_advance_id, chits_installment_id, amount } = req.body;
    return await adminService.applyAdvanceService(res, member_advance_id, chits_installment_id, amount, req.user);
  } catch (error) {
    console.error('Error in applyAdvance:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllCollectionSubmissions = async (req, res) => {
  try {
    let { collection_agent_id, type, min, max, from_date, to_date, group_id, payment_mode } = req.body || {};
    const companyId = (req.user.role === 'staff' || req.user.role === 'member') ? req.user.company_id : req.user.id;
    if (req.user.role === 'member') {
      collection_agent_id = req.user.id;
    }
    return await adminService.getAllCollectionSubmissionsService(res, collection_agent_id, type, min, max, companyId, from_date, to_date, group_id, getBaseUrl(req), payment_mode);
  } catch (error) {
    console.error('Error in getAllCollectionSubmissions:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeOrUpdateGallery = async (req, res) => {
  return await adminService.storeOrUpdateGalleryService(res, req.body, req.user);
};

const getAllGallery = async (req, res) => {
  return await adminService.getAllGalleryService(res, req.body, req.user);
};

const getGalleryById = async (req, res) => {
  return await adminService.getGalleryByIdService(res, req.body.id, req.user);
};

const deleteGallery = async (req, res) => {
  return await adminService.deleteGalleryService(res, req.body.id, req.user);
};

const getInstallmentsByGroup = async (req, res) => {
  try {
    const { group_id, enrollment_id, member_id, min, max } = req.body || {};
    return await adminService.getInstallmentsByGroupService(res, group_id, enrollment_id, member_id, min, max, req.user);
  } catch (error) {
    console.error('Error in getInstallmentsByGroup:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const recordWinner = async (req, res) => {
  try {
    const data = { ...req.body };
    if (req.user && req.user.role === 'company' && req.user.id) {
      data.company_id = req.user.id;
    }
    return await adminService.recordWinnerService(res, data, req.user);
  } catch (error) {
    console.error('Error in recordWinner:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const sendMemberVerificationOtp = async (req, res) => {
  try {
    const { member_id } = req.body || {};
    return await adminService.sendMemberVerificationOtpService(res, member_id);
  } catch (error) {
    console.error('Error in sendMemberVerificationOtp:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const verifyMemberOtp = async (req, res) => {
  try {
    const { member_id, otp } = req.body || {};
    return await adminService.verifyMemberOtpService(res, member_id, otp);
  } catch (error) {
    console.error('Error in verifyMemberOtp:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getDashboardSummary = async (req, res) => {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.getDashboardSummaryService(res, companyId);
  } catch (error) {
    console.error('Error in getDashboardSummary:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const registerAdminToken = async (req, res) => {
  try {
    return await adminNotificationService.registerAdminTokenService(res, req.user, req.body);
  } catch (error) {
    console.error('Error in registerAdminToken:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const sendManualNotification = async (req, res) => {
  try {
    return await adminNotificationService.sendManualNotificationService(res, req.user, req.body);
  } catch (error) {
    console.error('Error in sendManualNotification:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAdminNotificationHistory = async (req, res) => {
  try {
    const { min, max, search } = req.body || {};
    return await adminNotificationService.getAdminNotificationHistoryService(res, req.user, min, max, search);
  } catch (error) {
    console.error('Error in getAdminNotificationHistory:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getSentNotificationHistory = async (req, res) => {
  try {
    // company comes from the token inside the service; the body only carries paging/search/source
    return await adminNotificationService.getSentNotificationHistoryService(res, req.user, req.body || {});
  } catch (error) {
    console.error('Error in getSentNotificationHistory:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAdminNotificationBadgeCount = async (req, res) => {
  try {
    return await adminNotificationService.getAdminNotificationBadgeCountService(res, req.user);
  } catch (error) {
    console.error('Error in getAdminNotificationBadgeCount:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const markAdminNotificationRead = async (req, res) => {
  try {
    const { notification_id } = req.body || {};
    return await adminNotificationService.markAdminNotificationReadService(res, req.user, notification_id);
  } catch (error) {
    console.error('Error in markAdminNotificationRead:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const markAllAdminNotificationsRead = async (req, res) => {
  try {
    return await adminNotificationService.markAllAdminNotificationsReadService(res, req.user);
  } catch (error) {
    console.error('Error in markAllAdminNotificationsRead:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const deleteAdminNotification = async (req, res) => {
  try {
    const { notification_id, delete_all } = req.body || {};
    return await adminNotificationService.deleteAdminNotificationService(res, req.user, notification_id, delete_all);
  } catch (error) {
    console.error('Error in deleteAdminNotification:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const storeDirectPayment = async (req, res) => {
  try {
    return await adminService.storeDirectPaymentService(res, req.user, req.body);
  } catch (error) {
    console.error('Error in storeDirectPayment:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getMemberDocumentsAdmin = async (req, res) => {
  try {
    const { group_id, member_id } = req.body;
    return await adminService.getMemberDocumentsAdminService(res, group_id, member_id, req.user);
  } catch (error) {
    console.error('Error in getMemberDocumentsAdmin:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const verifyMemberDocument = async (req, res) => {
  try {
    return await adminService.verifyMemberDocumentService(res, { ...req.body, verifiedBy: req.user?.id }, req.user);
  } catch (error) {
    console.error('Error in verifyMemberDocument:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllAuditLogs = async (req, res) => {
  try {
    const { user_id, action_type, min, max, search } = req.body || {};
    
    // STRICT TENANT SCOPING: ignore req.body for authorization
    let companyId = null;
    if (req.user && req.user.role === 'company') {
      companyId = req.user.id;
    } else if (req.user && req.user.role === 'staff') {
      companyId = req.user.company_id;
    }

    return await adminService.getAllAuditLogsService(res, user_id, action_type, min, max, search, companyId);
  } catch (error) {
    console.error('Error in getAllAuditLogs:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAllReceipts = async (req, res) => {
  try {
    const companyId = await adminService.resolveCompanyIdForAuth(req.user);
    return await adminService.getAllReceiptsService(res, companyId, req.body);
  } catch (error) {
    console.error('Error in getAllReceipts:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

// System Administration Endpoints

const getSystemAuditLogs = async (req, res) => {
  return await adminService.getSystemAuditLogsService(res, req.user, req.body);
};

const getSystemSettings = async (req, res) => {
  return await adminService.getSystemSettingsService(res);
};

const updateBusinessDate = async (req, res) => {
  return await adminService.updateBusinessDateService(res, req.user, req.body);
};

const updateSchedulerMode = async (req, res) => {
  return await adminService.updateSchedulerModeService(res, req.user, req.body);
};

const getSystemImpactPreview = async (req, res) => {
  return await adminService.getSystemImpactPreviewService(res, req.user, req.query.date);
};

const runSystemJobs = async (req, res) => {
  return await adminService.runSystemJobsService(res, req.user, req.body);
};

// Customer Visit Endpoints

const getAllCustomerVisits = async (req, res) => {
  try {
    return await adminService.getAllCustomerVisitsService(res, req.user, req.body);
  } catch (error) {
    console.error('Error in getAllCustomerVisits:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getCustomerVisitById = async (req, res) => {
  try {
    return await adminService.getCustomerVisitByIdService(res, req.user, req.body);
  } catch (error) {
    console.error('Error in getCustomerVisitById:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const updateCustomerVisitStatus = async (req, res) => {
  try {
    return await adminService.updateCustomerVisitStatusService(res, req.user, req.body);
  } catch (error) {
    console.error('Error in updateCustomerVisitStatus:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getLedgerReport = async (req, res) => {
  try {
    return await adminService.getLedgerReportService(res, req.body, req.user);
  } catch (error) {
    console.error('Error in getLedgerReport:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getCompanySetup = async (req, res) => {
  try {
    return await adminService.getCompanySetupService(res, req.user);
  } catch (error) {
    console.error('Error in getCompanySetup:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const updateCompanySetup = async (req, res) => {
  try {
    return await adminService.updateCompanySetupService(res, req.body, req.user);
  } catch (error) {
    console.error('Error in updateCompanySetup:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getStatutoryReport = async (req, res) => {
  try {
    return await adminService.getStatutoryReportService(res, req.body, req.user);
  } catch (error) {
    console.error('Error in getStatutoryReport:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getMemberReferrals = async (req, res) => {
  try {
    const { min, max, search, status } = req.body;
    return await adminService.getMemberReferralsService(res, min, max, search, status, req.user);
  } catch (error) {
    console.error('Error in getMemberReferrals:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const updateMemberReferralStatus = async (req, res) => {
  try {
    const { referral_id, status } = req.body;
    return await adminService.updateMemberReferralStatusService(res, referral_id, status, req.user);
  } catch (error) {
    console.error('Error in updateMemberReferralStatus:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const searchEnquiry = async (req, res) => {
  try {
    return await adminService.searchEnquiryService(res, req.body, await adminService.resolveCompanyIdForAuth(req.user));
  } catch (error) {
    console.error('Error in searchEnquiry:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const testSendTwilioOtp = async (req, res) => {
  try {
    const { mobile_number, channel, country_code } = req.body;
    const result = await twilioService.sendVerificationOtp(mobile_number, channel || 'sms', country_code || null);
    if (!result.success) {
      return errorResponse(res, statusCodes.BAD_REQUEST, result.message || 'Failed to send OTP via Twilio', result);
    }
    return successResponse(res, statusCodes.OK, result.message || 'Test OTP processed successfully', result);
  } catch (error) {
    console.error('Error in testSendTwilioOtp:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const testVerifyTwilioOtp = async (req, res) => {
  try {
    const { mobile_number, otp, country_code } = req.body;
    const result = await twilioService.checkVerificationOtp(mobile_number, otp, country_code || null);
    if (!result.valid) {
      return errorResponse(res, statusCodes.BAD_REQUEST, result.message || 'Invalid OTP code', result);
    }
    return successResponse(res, statusCodes.OK, result.message || 'Test OTP verified successfully', result);
  } catch (error) {
    console.error('Error in testVerifyTwilioOtp:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};

const getAppSupportedCountries = async (req, res) => {
  try {
    return await adminService.getAppSupportedCountriesService(res);
  } catch (error) {
    console.error('Error in getAppSupportedCountries:', error);
    return errorResponse(res, statusCodes.INTERNAL_SERVER_ERROR, 'Internal server error');
  }
};


module.exports = {

  storeOrUpdateFAQ,
  getAllFAQ,
  getFAQById,
  deleteFAQ,
  storeOrUpdateTermsPrivacy,
  getTermsPrivacy,
  logout,
  storeOrUpdateContactUs,
  getAllContactUs,
  getContactUsById,
  deleteContactUs,
  changePassword,
  loginAdmin,
  storeOrUpdateCompanyRegistraction,
  getAllCompanyDetails,
  deleteCompany,
  loginCompany,
  refreshToken,
  forgotPassword,
  resendOtp,
  verifyOtp,
  resetPassword,
  storeOrUpdateMember,
  getAllMemberDetails,
  getMember360Report,
  deleteMember,
  uploadDocument,
  storeOrUpdateRoute,
  getAllRouteDetails,
  deleteRoute,
  storeOrUpdateArea,
  getAllAreaDetails,
  deleteArea,
  storeOrUpdateChitsGroup,
  getAllChitsGroupDetails,
  deleteChitsGroup,
  updateChitsGroupStatus,
  checkChitsGroupCapacity,
  importLocations,
  getCountriesList,
  getStatesList,
  storeOrUpdateDistrict,
  getAllDistrictDetails,
  storeOrUpdateCity,
  getAllCityDetails,
  getDistrictsList,
  deleteCity,
  fetchStaticDropdown,
  lateJoinPreview,
  storeOrUpdateEnrollment,
  updateJointHolders,
  getAllEnrollmentDetails,
  deleteEnrollment,
  getPositionNumbers,
  storeOrUpdateUpcomingChit,
  getAllUpcomingChits,
  deleteUpcomingChit,
  updateFavorites,
  getGroupMembers,
  storeOrUpdateSuitFileInformation,
  getAllSuitFileInformation,
  deleteSuitFileInformation,
  storeOrUpdateAuction,
  getAllAuctions,
  getAuctionProgress,
  getAuctionPayoutBreakdown,
  deleteAuction,
  getAllSubcategories,
  getAgentByAgentType,
  getAgentEnrollments,
  storeOrUpdateAgentTargetEntry,
  getAllAgentTargetEntry,
  getFilteredMembersByGroupAndAgent,
  transferAgentUpdate,
  getBusinessListUnderMembers,
  getAllGroupUnderStaticLists,
  getCompanyById,
  getMemberById,
  getRouteById,
  getAreaById,
  getChitsGroupById,
  getCountryById,
  getStateById,
  getDistrictById,
  getCityById,
  getEnrollmentById,
  getUpcomingChitById,
  getSuitFileInformationById,
  getAuctionById,
  storeOrUpdateGroupUnderStaticList,
  deleteGroupUnderStaticList,
  getGroupUnderStaticListById,
  storeOrUpdateAccountCreationDetail,
  getAllAccountCreationDetails,
  getAllAccountTree,
  getAccountCreationDetailById,
  deleteAccountCreationDetail,
  bulkEditAccountCreationDetails,
  storeOrUpdateSelfChit,
  getAllSelfChitDetails,
  getSelfChitById,
  deleteSelfChit,
  storeOrUpdateConfigureBusinessAgentCommission,
  getAllConfigureBusinessAgentCommissions,
  getConfigureBusinessAgentCommissionById,
  deleteConfigureBusinessAgentCommission,
  storeOrUpdateHistoryBusinessAgent,
  getAllHistoryBusinessAgents,
  getAllCompanyHistoryBusinessAgents,
  getHistoryBusinessAgentById,
  deleteHistoryBusinessAgent,
  getBusinessAgentCommissionSummary,
  getBusinessAgentChitDetail,
  getHistoryByGroupId,
  updateCollectionSubmissionStatus,
  getAllCollectionSubmissions,
  storeOrUpdateGallery,
  getAllGallery,
  getGalleryById,
  deleteGallery,
  getInstallmentsByGroup,
  recordWinner,
  sendMemberVerificationOtp,
  verifyMemberOtp,
  storeOrUpdateStaff,
  getAllStaff,
  getStaffById,
  deleteStaff,
  staffChangePassword,
  storeOrUpdateRole,
  getAllRole,
  getRoleById,
  deleteRole,
  getDashboardSummary,
  getTopCollectionAgents,
  getTopBusinessAgents,
  getCommissionEarnedDetails,
  getDividendDistributedDetails,
  registerAdminToken,
  sendManualNotification,
  getAdminNotificationHistory,
  getSentNotificationHistory,
  getAdminNotificationBadgeCount,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
  deleteAdminNotification,
  storeDirectPayment,
  getAllAuditLogs,
  getMemberDocumentsAdmin,
  verifyMemberDocument,
  getAllReceipts,
  getSystemSettings,
  getSystemAuditLogs,
  updateBusinessDate,
  updateSchedulerMode,
  getSystemImpactPreview,
  runSystemJobs,
  getAllCustomerVisits,
  getCustomerVisitById,
  updateCustomerVisitStatus,
  getLedgerReport,
  getStatutoryReport,
  getCompanySetup,
  updateCompanySetup,
  searchEnquiry,
  getMemberReferrals,
  updateMemberReferralStatus,
  testSendTwilioOtp,
  testVerifyTwilioOtp,
  getAppSupportedCountries,
  getAdvancesByMember,
  applyAdvance
};


