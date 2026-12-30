const Joi = require('joi');
const { normalizePlatformType } = require('../utils/platformHelper');
const { isValidVersion } = require('../utils/versionCompare');
// L-BE (transactions-chitcare-parity): helpers for the optional keys added to list routes.
const txv = require('./transactionsValidation');

// E2E-016 (2026-10-14): place names (district, city, route, area) are trimmed and at most 100
// characters. Triage assumption D2 - pending owner confirmation of the 100 limit.
const placeName = (label) => Joi.string().trim().max(100).required().messages({
  'any.required': `${label} is required`,
  'string.empty': `${label} cannot be empty`,
  'string.base': `${label} must be text`,
  'string.max': `${label} can be at most 100 characters`
});

// Notes given or received with a cash entry (sheet row 132): how many of each value, plus loose coins in rupees.
// Optional: the apps and older screens do not send it. The service checks that it adds up to the cash amount.
const noteCount = Joi.number().integer().min(0).max(1000000);
const cashNotes = Joi.object({
  ...Object.fromEntries([2000, 500, 200, 100, 50, 20, 10, 5, 2, 1].map((v) => [v, noteCount])),
  coins: Joi.number().min(0).max(1000000).precision(2)
}).allow(null).optional();

const loginAdminSchema = Joi.object({
  email: Joi.string().email({ tlds: { allow: false } }).required().messages({
    'string.email': 'Please provide a valid email',
    'any.required': 'Email is required',
    'string.empty': 'Email cannot be empty'
  }),
  password: Joi.string().required().messages({
    'any.required': 'Password is required',
    'string.empty': 'Password cannot be empty'
  })
});

const companyValidator = Joi.object({
  id: Joi.string().uuid().optional().messages({
    'string.uuid': 'Invalid Company ID format'
  }),
  company_name: Joi.string().required().messages({
    'any.required': 'Company name is required',
    'string.empty': 'Company name cannot be empty'
  }),
  company_address: Joi.string().allow('', null).optional(),
  bank_name: Joi.string().allow('', null).optional(),
  gst_percentage: Joi.number().precision(2).optional(),
  cheque_return_charges: Joi.number().precision(2).optional(),
  enrollement_charges: Joi.number().precision(2).optional(),
  notice_charges: Joi.number().precision(2).optional(),
  tranaction_lock_days: Joi.number().integer().optional(),
  latitude: Joi.string().allow('', null).optional(),
  longitude: Joi.string().allow('', null).optional(),
  location: Joi.string().allow('', null).optional(),
  gst_number: Joi.string().allow('', null).optional(),
  pan_number: Joi.string().allow('', null).optional(),
  sac_code: Joi.string().allow('', null).optional(),
  rect_print_format: Joi.number().integer().optional(),
  company_email: Joi.string().email({ tlds: { allow: false } }).required().messages({
    'string.email': 'Please provide a valid email',
    'any.required': 'Email is required',
    'string.empty': 'Email cannot be empty'
  }),
  company_password: Joi.alternatives().conditional('id', {
    is: Joi.exist(),
    then: Joi.string().allow('', null).optional(),
    otherwise: Joi.string().required().messages({
      'any.required': 'Password is required',
      'string.empty': 'Password cannot be empty'
    })
  }),
  company_id: Joi.string().allow('', null).optional(),
  gst_type: Joi.number().integer().valid(1, 2).optional().messages({
    'any.only': 'GST type must be 1 (General) or 2 (Divided)'
  })
});

const getAllCompanySchema = Joi.object({
  min: Joi.number().integer().min(0).optional().messages({
    'number.min': 'Min must be greater than or equal to 0'
  }),
  max: Joi.number().integer().min(1).optional().messages({
    'number.min': 'Max must be greater than or equal to 1'
  })
});

const deleteCompanySchema = Joi.object({
  id: Joi.string().uuid().required().messages({
    'any.required': 'Company ID is required',
    'string.empty': 'Company ID cannot be empty',
    'string.uuid': 'Invalid Company ID format'
  })
});

const companyLoginSchema = Joi.object({
  user_code: Joi.string().required().messages({
    'any.required': 'User Code is required',
    'string.empty': 'User Code cannot be empty'
  }),
  company_password: Joi.string().required().messages({
    'any.required': 'Password is required',
    'string.empty': 'Password cannot be empty'
  }),
  type: Joi.number().integer().valid(1, 2).required().messages({
    'any.required': 'Login type is required',
    'any.only': 'Invalid login type'
  }),
  fcm_token: Joi.string().allow('', null).optional(),
  device_token: Joi.string().allow('', null).optional(),
  fcmToken: Joi.string().allow('', null).optional(),
  deviceToken: Joi.string().allow('', null).optional(),
  push_token: Joi.string().allow('', null).optional(),
  pushToken: Joi.string().allow('', null).optional(),
  token: Joi.string().allow('', null).optional(),
  device_id: Joi.string().allow('', null).optional(),
  device_unique_id: Joi.string().allow('', null).optional(),
  platform_type: Joi.alternatives().try(
    Joi.number().integer().valid(1, 2, 3),
    Joi.string().valid('1', '2', '3', 'android', 'ios', 'web', 'other')
  ).allow('', null).optional(),
  device_details: Joi.alternatives().try(Joi.string(), Joi.object()).allow('', null).optional()
});

const forgotPasswordSchema = Joi.object({
  user_code: Joi.alternatives().try(Joi.string(), Joi.number()).required().messages({
    'any.required': 'User code is required',
    'string.empty': 'User code cannot be empty'
  }),
  type: Joi.number().integer().valid(1, 2).required().messages({
    'any.required': 'Type is required',
    'any.only': 'Invalid type'
  })
});

const resendOtpSchema = Joi.object({
  user_code: Joi.alternatives().try(Joi.string(), Joi.number()).required().messages({
    'any.required': 'User code is required',
    'string.empty': 'User code cannot be empty'
  }),
  type: Joi.number().integer().valid(1, 2).required().messages({
    'any.required': 'Type is required',
    'any.only': 'Invalid type'
  })
});

const verifyOtpSchema = Joi.object({
  user_code: Joi.string().required(),
  type: Joi.number().integer().valid(1, 2).required(),
  otp: Joi.string().length(6).required()
});

const sendMemberOtpSchema = Joi.object({
  member_id: Joi.number().integer().required()
});

const verifyMemberOtpSchema = Joi.object({
  member_id: Joi.number().integer().required(),
  otp: Joi.string().length(6).required()
});

const testSendTwilioOtpSchema = Joi.object({
  mobile_number: Joi.string().required().messages({
    'any.required': 'Mobile number is required',
    'string.empty': 'Mobile number cannot be empty'
  }),
  country_code: Joi.string().optional().allow(null, ''),
  channel: Joi.string().valid('sms', 'whatsapp', 'call').default('sms')
});

const testVerifyTwilioOtpSchema = Joi.object({
  mobile_number: Joi.string().required().messages({
    'any.required': 'Mobile number is required',
    'string.empty': 'Mobile number cannot be empty'
  }),
  country_code: Joi.string().optional().allow(null, ''),
  otp: Joi.string().required().messages({
    'any.required': 'OTP code is required',
    'string.empty': 'OTP code cannot be empty'
  })
});



const resetPasswordSchema = Joi.object({
  user_code: Joi.string().required(),
  type: Joi.number().integer().valid(1, 2).required(),
  password: Joi.string().min(8).required(),
  reset_token: Joi.string().required()
});

const refreshTokenSchema = Joi.object({
  refresh_token: Joi.string().required().messages({
    'any.required': 'Refresh token is required',
    'string.empty': 'Refresh token cannot be empty'
  })
});

const memberValidator = Joi.object({
  id: Joi.number().integer().optional().messages({
    'number.base': 'Invalid Member ID format'
  }),
  member_id: Joi.string().allow('', null).optional(),
  name_prefix: Joi.number().integer().allow(null).optional(),
  rep_by_first_name: Joi.string().allow('', null).optional(),
  sur_name: Joi.string().allow('', null).optional(),
  name: Joi.string().required().messages({
    'any.required': 'Name is required',
    'string.empty': 'Name cannot be empty'
  }),
  date_of_birth: Joi.date().iso().allow('', null).optional(),
  age: Joi.number().integer().allow('', null).optional(),
  registration_date: Joi.date().iso().allow('', null).optional(),
  parental_prefix: Joi.number().integer().allow(null).optional(),
  parental_name: Joi.string().allow('', null).optional(),
  guardian_name: Joi.string().allow('', null).optional(),
  relation: Joi.string().allow('', null).optional(),
  gender: Joi.number().integer().allow(null).optional(),
  mobile_number: Joi.string().allow('', null).optional(),
  country_code: Joi.string().trim().uppercase().when('id', {
    is: Joi.exist().not(null),
    then: Joi.optional().allow('', null),
    otherwise: Joi.required().messages({
      'any.required': 'Country code is required',
      'string.empty': 'Country code cannot be empty'
    })
  }),
  email: Joi.string().email({ tlds: { allow: false } }).allow('', null).optional(),
  gst_number: Joi.string().allow('', null).optional(),
  marital_status: Joi.number().integer().allow('', null).optional(),
  married_date: Joi.date().iso().allow('', null).optional(),
  introduced_as: Joi.any().optional(),
  account_number: Joi.string().allow('', null).optional(),
  account_holder_name: Joi.string().allow('', null).optional(),
  bank_branch: Joi.string().allow('', null).optional(),
  bank_name: Joi.string().allow('', null).optional(),
  ifsc_code: Joi.string().allow('', null).optional(),
  upload_image: Joi.string().allow('', null).optional(),
  upload_signature: Joi.string().allow('', null).optional(),
  passbook_details: Joi.string().allow('', null).optional(),
  employee_occupation: Joi.number().integer().allow(null).optional(),
  employee_type: Joi.number().integer().allow(null).optional(),
  employee_organisation: Joi.string().allow('', null).optional(),
  employee_designation: Joi.string().allow('', null).optional(),
  employee_department: Joi.string().allow('', null).optional(),
  employee_id: Joi.string().allow('', null).optional(),
  employee_date_of_joining: Joi.date().iso().allow('', null).optional(),
  employee_retirement_date: Joi.date().iso().allow('', null).optional(),
  employee_net_salary: Joi.number().allow('', null).optional(),
  business_type: Joi.number().integer().allow(null).optional(),
  business_firm_name: Joi.string().allow('', null).optional(),
  business_capital: Joi.number().allow('', null).optional(),
  business_income: Joi.number().allow('', null).optional(),
  annual_income: Joi.number().allow('', null).optional(),
  description: Joi.string().allow('', null).optional(),
  farmer_land_acres: Joi.number().allow('', null).optional(),
  address_info_door_no: Joi.string().allow('', null).optional(),
  address_info_street_name: Joi.string().allow('', null).optional(),
  address_info_address: Joi.string().allow('', null).optional(),
  address_info_city_id: Joi.string().uuid().allow('', null).optional(),
  address_info_phone: Joi.string().allow('', null).optional(),
  address_info_same_as_residential_status: Joi.boolean().allow('', null).optional(),
  address_info_office_door_no: Joi.string().allow('', null).optional(),
  address_info_office_street_name: Joi.string().allow('', null).optional(),
  address_info_office_address: Joi.string().allow('', null).optional(),
  address_info_office_city_id: Joi.string().uuid().allow('', null).optional(),
  address_info_office_phone: Joi.string().allow('', null).optional(),
  address_info_corresponding_address_status: Joi.number().integer().default(0),
  other_info_kyc_details: Joi.any().optional(),
  other_info_reference: Joi.string().allow('', null).optional(),
  other_info_remarks: Joi.string().allow('', null).optional(),
  other_info_mobile_access: Joi.boolean().allow('', null).optional(),
  other_info_web_access: Joi.boolean().allow('', null).optional(),
  other_info_user_code: Joi.number().integer().min(100000).allow('', null).optional(),
  other_info_user_password: Joi.string().allow('', null).optional(),
  company_id: Joi.string().uuid().allow('', null).optional(),
  group_status: Joi.number().integer().valid(0, 1).default(0).optional()
});

const getAllMemberSchema = Joi.object({
  company_id: Joi.string().uuid().allow('', null).optional(),
  introduced_as: Joi.alternatives().try(Joi.string(), Joi.number()).allow('', null).optional(),
  // Optional registration-date range (yyyy-mm-dd, inclusive); added 2026-11-01 for the web Member List.
  from_date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow('', null).optional(),
  to_date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow('', null).optional(),
  min: Joi.number().integer().min(0).optional().messages({
    'number.min': 'Min must be greater than or equal to 0'
  }),
  max: Joi.number().integer().min(1).optional().messages({
    'number.min': 'Max must be greater than or equal to 1'
  }),
  search: Joi.string().allow('', null).optional(),
  verification_status: Joi.string().valid('verified', 'unverified', 'all', '').allow(null).optional(),
  is_verified: Joi.alternatives().try(Joi.boolean(), Joi.number(), Joi.string()).allow('', null).optional()
});

const deleteMemberSchema = Joi.object({
  id: Joi.number().integer().required().messages({
    'any.required': 'Member ID is required',
    'number.base': 'Invalid Member ID format'
  })
});

const uploadDocumentSchema = Joi.object({
  type: Joi.number().integer().valid(1, 2).required().messages({
    'any.required': 'Upload type is required',
    'any.only': 'Upload type must be 1 (single) or 2 (multiple)'
  })
});

const routeValidator = Joi.object({
  id: Joi.number().integer().optional().messages({
    'number.base': 'Invalid Route ID format'
  }),
  city_id: Joi.string().uuid().required().messages({
    'any.required': 'City ID is required',
    'string.uuid': 'Invalid City ID format'
  }),
  route_name: placeName('Route name')
});

const getAllRouteSchema = Joi.object({
  min: Joi.number().integer().min(0).optional().messages({
    'number.min': 'Min must be greater than or equal to 0'
  }),
  max: Joi.number().integer().min(1).optional().messages({
    'number.min': 'Max must be greater than or equal to 1'
  }),
  search: Joi.string().allow('', null).optional()
});

const deleteRouteSchema = Joi.object({
  id: Joi.number().integer().required().messages({
    'any.required': 'Route ID is required',
    'number.base': 'Invalid Route ID format'
  })
});

const areaValidator = Joi.object({
  id: Joi.number().integer().optional().messages({
    'number.base': 'Invalid Area ID format'
  }),
  route_id: Joi.number().integer().required().messages({
    'any.required': 'Route ID is required',
    'number.base': 'Invalid Route ID format'
  }),
  area_name: placeName('Area name')
});

const getAllAreaSchema = Joi.object({
  min: Joi.number().integer().min(0).optional().messages({
    'number.min': 'Min must be greater than or equal to 0'
  }),
  max: Joi.number().integer().min(1).optional().messages({
    'number.min': 'Max must be greater than or equal to 1'
  }),
  search: Joi.string().allow('', null).optional()
});

const deleteAreaSchema = Joi.object({
  id: Joi.number().integer().required().messages({
    'any.required': 'Area ID is required',
    'number.base': 'Invalid Area ID format'
  })
});

const chitsGroupValidator = Joi.object({
  id: Joi.string().uuid().optional().messages({
    'string.uuid': 'Invalid Chits Group ID format'
  }),
  group_name: Joi.string().allow('', null).optional(),
  chit_category_id: Joi.number().integer().allow(null).optional(),
  // Creating a FIXED chit (category 2, no id) needs its scheme template (sheet row 46, 2026-11-04). Editing a stored group is not forced:
  // groups saved before this rule may have no template. Open auction groups never need one.
  scheme_configuration_id: Joi.when('chit_category_id', {
    is: 2,
    then: Joi.when('id', {
      is: Joi.exist(),
      then: Joi.string().uuid().allow(null).optional(),
      otherwise: Joi.string().uuid().required().messages({
        'any.required': 'Chit scheme template is required for a fixed chit',
        'string.base': 'Chit scheme template is required for a fixed chit',
        'string.empty': 'Chit scheme template is required for a fixed chit',
        'string.guid': 'Chit scheme template is not valid',
      }),
    }),
    otherwise: Joi.string().uuid().allow(null).optional(),
  }),
  chit_series_term: Joi.number().integer().min(1).required().messages({
    'any.required': 'Chit series term is required',
    'number.min': 'Chit series term must be at least 1'
  }),
  auction_type: Joi.number().integer().min(1).required().messages({
    'any.required': 'Auction type is required',
    'number.min': 'Please select an auction type'
  }),
  // E2E-020 (2026-10-14): a chit amount must be above 0 and a group needs at least 1 instalment.
  // Required on create (the DB columns are NOT NULL), optional on update but never null.
  // Max: chit amount = DECIMAL(15,2) column limit; instalments 1000 is a technical sanity bound
  // (one schedule row per instalment per ticket), not a business rule.
  chit_amount: Joi.number().precision(2).greater(0).max(9999999999999.99).when('id', {
    is: Joi.exist().not(null),
    then: Joi.optional(),
    otherwise: Joi.required()
  }).messages({
    'any.required': 'Chit amount is required',
    'number.base': 'Chit amount must be a number',
    'number.greater': 'Chit amount must be more than 0',
    'number.max': 'Chit amount is too large'
  }),
  no_of_installments: Joi.number().integer().min(1).max(1000).when('id', {
    is: Joi.exist().not(null),
    then: Joi.optional(),
    otherwise: Joi.required()
  }).messages({
    'any.required': 'Number of installments is required',
    'number.base': 'Number of installments must be a whole number',
    'number.integer': 'Number of installments must be a whole number',
    'number.min': 'Number of installments must be at least 1',
    'number.max': 'Number of installments cannot be more than 1000'
  }),
  chit_agreement_number: Joi.string().allow('', null).optional(),
  pso_date: Joi.date().iso().allow('', null).optional(),
  pso_number: Joi.string().allow('', null).optional(),
  ca_date: Joi.date().iso().allow('', null).optional(),
  commencement_date: Joi.date().iso().when('id', {
    is: Joi.exist().not(null),
    then: Joi.optional(),
    otherwise: Joi.required().messages({
      'any.required': 'Commencement date is required',
      'date.base': 'Commencement date must be a valid date'
    })
  }),
  term_date: Joi.date().iso().allow('', null).optional(),
  enrollment_fee: Joi.number().precision(2).min(0).max(9999999999999.99).allow(null).optional().messages({
    'number.min': 'Enrollment fee cannot be negative'
  }),
  company_chit_number: Joi.number().integer().min(1).max(1000).allow(null).optional().messages({
    'number.min': 'Company chit number must be at least 1',
    'number.max': 'Company chit number cannot be more than 1000'
  }),
  no_auction_installment: Joi.number().integer().min(0).max(1000).allow(null).optional().messages({
    'number.min': 'No-auction instalments cannot be negative'
  }),
  // Owner decision 2026-10-13: commission accepts 0 to 99 % (the 5% statutory cap is not wanted).
  company_commission: Joi.number().precision(2).min(0).max(99).allow(null).optional().messages({
    'number.min': 'Commission cannot be negative',
    'number.max': 'Commission cannot exceed 99%'
  }),
  // Maximum bid ceiling in % of the chit amount (R-8 / L24): 0 to 100.
  max_ceiling_in: Joi.number().precision(2).min(0).max(100).allow(null).optional().messages({
    'number.min': 'Maximum ceiling % cannot be negative',
    'number.max': 'Maximum ceiling % cannot exceed 100'
  }),
  // Penalty rates: % of the unpaid instalment per month of 30 days (0–100).
  penality_for_nps: Joi.number().min(0).max(100).precision(2).allow(null).optional(),
  penality_for_ps: Joi.number().min(0).max(100).precision(2).allow(null).optional(),
  auctions_per_month: Joi.number().integer().min(0).max(31).allow(null).optional().messages({
    'number.min': 'Auctions per month cannot be negative',
    'number.max': 'Auctions per month cannot be more than 31'
  }),
  installment_amount: Joi.number().precision(2).min(0).max(9999999999999.99).allow(null).optional().messages({
    'number.min': 'Instalment amount cannot be negative'
  }),
  auction_date: Joi.date().iso().allow('', null).optional(),
  days: Joi.number().integer().min(0).max(366).allow(null).optional().messages({
    'number.min': 'Days cannot be negative',
    'number.max': 'Days cannot be more than 366'
  }),
  bi_monthly_extra_input: Joi.string().allow('', null).optional(),
  auction_from: Joi.string().regex(/^([01]\d|2[0-3]):([0-5]\d)(:([0-5]\d))?$/).allow('', null).optional(),
  auction_to: Joi.string().regex(/^([01]\d|2[0-3]):([0-5]\d)(:([0-5]\d))?$/).allow('', null).optional(),
  dividend: Joi.number().integer().optional(),
  send_sms_to_all_customers: Joi.number().integer().valid(0, 1).optional(),
  fdr_number: Joi.string().allow('', null).optional(),
  fdr_type: Joi.number().integer().optional(),
  fdr_amount: Joi.number().precision(2).min(0).max(9999999999999.99).allow(null).optional().messages({
    'number.min': 'FDR amount cannot be negative'
  }),
  fdr_date: Joi.date().iso().allow('', null).optional(),
  no_of_months: Joi.number().integer().min(0).max(1200).allow(null).optional().messages({
    'number.min': 'Number of months cannot be negative'
  }),
  maturity_date: Joi.date().iso().allow('', null).optional(),
  roi_per_year: Joi.number().precision(2).min(0).max(100).allow(null).optional().messages({
    'number.min': 'Interest rate cannot be negative',
    'number.max': 'Interest rate cannot exceed 100%'
  }),
  fdr_mat_amt: Joi.number().precision(2).min(0).max(9999999999999.99).allow(null).optional().messages({
    'number.min': 'FDR maturity amount cannot be negative'
  }),
  bank_name: Joi.string().allow('', null).optional(),
  bank_branch: Joi.string().allow('', null).optional(),
  asset_description: Joi.string().allow('', null).optional(),
  asset_value: Joi.number().precision(2).min(0).max(9999999999999.99).allow(null).optional().messages({
    'number.min': 'Asset value cannot be negative'
  }),
  company_id: Joi.string().uuid().allow('', null).optional(),
  running_status: Joi.number().integer().allow(null).optional(),
  self_chits_as_company_months: Joi.boolean().allow(null).optional(),
  chits_group_status: Joi.number().integer().allow(null).optional(),
  chit_start_date: Joi.date().iso().allow('', null).optional(),
  chit_end_date: Joi.date().iso().allow('', null).optional(),
  // Day of the month the instalment falls due (1-31; short months are clamped by schemeHelpers).
  due_date_number_count: Joi.number().integer().min(1).max(31).allow(null).optional().messages({
    'number.min': 'Due day must be between 1 and 31',
    'number.max': 'Due day must be between 1 and 31'
  })
});

const getAllChitsGroupSchema = Joi.object({
  company_id: Joi.string().uuid().allow('', null).optional(),
  min: Joi.number().integer().min(0).optional().messages({
    'number.min': 'Min must be greater than or equal to 0'
  }),
  max: Joi.number().integer().min(1).optional().messages({
    'number.min': 'Max must be greater than or equal to 1'
  }),
  search: Joi.string().allow('', null).optional(),
  enrollment_status: Joi.number().integer().valid(0, 1).optional(),
  not_status: Joi.number().integer().valid(0, 1).optional(),
  chits_group_status: Joi.number().integer().valid(0, 1, 2).allow(null).optional(),
  from_date: Joi.date().iso().allow('', null).optional(),
  to_date: Joi.date().iso().allow('', null).optional(),
  sort: Joi.string().valid('chit_value_asc', 'chit_value_desc').allow('', null).optional()
});

const getAgentLeaderboardSchema = Joi.object({
  company_id: Joi.string().uuid().allow('', null).optional(),
  min: Joi.number().integer().min(0).optional(),
  max: Joi.number().integer().min(1).optional(),
  search: Joi.string().allow('', null).optional(),
  from_date: Joi.date().iso().allow('', null).optional(),
  to_date: Joi.date().iso().allow('', null).optional(),
  month: Joi.number().integer().min(1).max(12).optional(),
  year: Joi.number().integer().optional()
});

const getFinancialsDetailSchema = Joi.object({
  company_id: Joi.string().uuid().allow('', null).optional(),
  min: Joi.number().integer().min(0).optional(),
  max: Joi.number().integer().min(1).optional(),
  search: Joi.string().allow('', null).optional(),
  group_id: Joi.string().uuid().allow('', null).optional(),
  from_date: Joi.date().iso().allow('', null).optional(),
  to_date: Joi.date().iso().allow('', null).optional(),
  month: Joi.number().integer().min(1).max(12).optional(),
  year: Joi.number().integer().optional()
});

const deleteChitsGroupSchema = Joi.object({
  id: Joi.string().uuid().required().messages({
    'any.required': 'Chits Group ID is required',
    'string.uuid': 'Invalid Chits Group ID format'
  })
});

const changePasswordSchema = Joi.object({
  old_password: Joi.string().required().messages({
    'any.required': 'Old password is required',
    'string.empty': 'Old password cannot be empty'
  }),
  new_password: Joi.string().min(8).required().messages({
    'any.required': 'New password is required',
    'string.empty': 'New password cannot be empty',
    'string.min': 'New password must be at least 8 characters long'
  })
});

const storeOrUpdateContactUsSchema = Joi.object({
  id: Joi.number().integer().optional(),
  company_id: Joi.string().uuid().allow('', null).optional().messages({
    'string.uuid': 'Invalid Company ID format'
  }),
  address: Joi.string().allow('', null).optional(),
  phone_numbers: Joi.array().items(Joi.string()).allow(null).optional(),
  emails: Joi.array().items(Joi.string().email({ tlds: { allow: false } }).messages({
    'string.email': 'Each email must be a valid email address'
  })).allow(null).optional(),
  website_link: Joi.string().allow('', null).optional(),
  social_media_links: Joi.object().allow(null).optional()
});

const getAllContactUsSchema = Joi.object({
  company_id: Joi.string().uuid().allow('', null).optional(),
  min: Joi.number().integer().min(0).optional().messages({
    'number.min': 'Min must be greater than or equal to 0'
  }),
  max: Joi.number().integer().min(1).optional().messages({
    'number.min': 'Max must be greater than or equal to 1'
  }),
  search: Joi.string().allow('', null).optional()
});

const deleteContactUsSchema = Joi.object({
  id: Joi.number().integer().required().messages({
    'any.required': 'Contact ID is required'
  })
});

const storeOrUpdateFAQSchema = Joi.object({
  id: Joi.number().integer().optional(),
  company_id: Joi.string().uuid().allow('', null).optional().messages({
    'string.uuid': 'Invalid Company ID format'
  }),
  question: Joi.string().required().messages({
    'any.required': 'Question is required',
    'string.empty': 'Question cannot be empty'
  }),
  answer: Joi.string().required().messages({
    'any.required': 'Answer is required',
    'string.empty': 'Answer cannot be empty'
  })
});

const getAllFAQSchema = Joi.object({
  company_id: Joi.string().uuid().allow('', null).optional(),
  min: Joi.number().integer().min(0).optional().messages({
    'number.min': 'Min must be greater than or equal to 0'
  }),
  max: Joi.number().integer().min(1).optional().messages({
    'number.min': 'Max must be greater than or equal to 1'
  }),
  search: Joi.string().allow('', null).optional()
});

const deleteFAQSchema = Joi.object({
  id: Joi.number().integer().required().messages({
    'any.required': 'FAQ ID is required'
  })
});

const storeOrUpdateTermsPrivacySchema = Joi.object({
  company_id: Joi.string().uuid().allow('', null).optional().messages({
    'string.uuid': 'Invalid Company ID format'
  }),
  type: Joi.number().integer().valid(1, 2).required().messages({
    'any.required': 'Type is required (1 - Terms and Conditions, 2 - Privacy Policy)',
    'any.only': 'Invalid type. Must be 1 or 2.'
  }),
  content: Joi.string().required().messages({
    'any.required': 'Content is required',
    'string.empty': 'Content cannot be empty'
  })
});

const getTermsPrivacySchema = Joi.object({
  company_id: Joi.string().uuid().allow('', null).optional().messages({
    'string.uuid': 'Invalid Company ID format'
  }),
  type: Joi.number().integer().valid(1, 2).required().messages({
    'any.required': 'Type is required (1 - Terms and Conditions, 2 - Privacy Policy)',
    'any.only': 'Invalid type. Must be 1 or 2.'
  })
});

const getMember360ReportSchema = Joi.object({
  member_id: Joi.alternatives().try(Joi.number().integer(), Joi.string()).required().messages({
    'any.required': 'Member ID is required',
    'string.empty': 'Member ID cannot be empty'
  }),
  company_id: Joi.string().uuid().allow('', null).optional()
});

// Reports > Accounts Ledger and Groups List Report (web only; neither app calls them).
// The global middleware in app.js turns '' into null before validation, so null is accepted for the optional keys.
// Dates are YYYY-MM-DD exactly (what <input type="date"> sends) and are NOT converted, so the service
// receives the same string as before. Unknown keys stay allowed; company_id is never used, so it is dropped.
const reportDate = (label) => Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).custom((value, helpers) => {
  const d = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) return helpers.error('any.invalid');
  return value;
}).allow(null).optional().messages({
  'string.base': `${label} must be a date (YYYY-MM-DD)`,
  'string.pattern.base': `${label} must be a date (YYYY-MM-DD)`,
  'any.invalid': `${label} must be a real calendar date (YYYY-MM-DD)`
});

const reportDateRange = {
  start_date: reportDate('Start date'),
  end_date: reportDate('End date'),
  company_id: Joi.any().strip()
};

const ledgerReportSchema = Joi.object({
  ...reportDateRange,
  member_id: Joi.number().integer().min(1).max(2147483647).allow(null).optional().messages({
    'number.base': 'Member ID must be a number',
    'number.integer': 'Member ID must be a whole number',
    'number.min': 'Member ID must be a positive whole number',
    'number.max': 'Member ID is too large',
    'number.unsafe': 'Member ID is too large'
  })
}).unknown(true);

const statutoryReportSchema = Joi.object({
  ...reportDateRange,
  group_status: Joi.number().integer().valid(0, 1, 2).optional().messages({
    'number.base': 'Group status must be 0 (Both), 1 (Running) or 2 (Closed)',
    'number.integer': 'Group status must be 0 (Both), 1 (Running) or 2 (Closed)',
    'any.only': 'Group status must be 0 (Both), 1 (Running) or 2 (Closed)'
  })
}).unknown(true);

// 'android' | 'ios' (the numeric codes 1 / 2 used by platform_type are also accepted)
const appPlatform = Joi.any().custom((value, helpers) => {
  const p = normalizePlatformType(value);
  return ['android', 'ios'].includes(p) ? p : helpers.error('any.invalid');
}).messages({ 'any.invalid': 'platform must be android or ios', 'any.required': 'platform is required' });

const appVersion = Joi.string().trim().custom((value, helpers) => (
  isValidVersion(value) ? value : helpers.error('any.invalid')
)).messages({ 'any.invalid': 'version must look like 1.2.3', 'any.required': 'version is required' });

module.exports = {
  ledgerReportSchema,
  statutoryReportSchema,
  getMember360ReportSchema,
  storeOrUpdateFAQSchema,
  getAllFAQSchema,
  deleteFAQSchema,
  storeOrUpdateTermsPrivacySchema,
  getTermsPrivacySchema,
  storeOrUpdateContactUsSchema,
  getAllContactUsSchema,
  deleteContactUsSchema,
  changePasswordSchema,
  loginAdminSchema,
  companyValidator,
  getAllCompanySchema,
  deleteCompanySchema,
  companyLoginSchema,
  forgotPasswordSchema,
  resendOtpSchema,
  verifyOtpSchema,
  sendMemberOtpSchema,
  verifyMemberOtpSchema,
  testSendTwilioOtpSchema,
  testVerifyTwilioOtpSchema,
  resetPasswordSchema,
  refreshTokenSchema,
  memberValidator,
  getAllMemberSchema,
  deleteMemberSchema,
  uploadDocumentSchema,
  routeValidator,
  getAllRouteSchema,
  deleteRouteSchema,
  areaValidator,
  getAllAreaSchema,
  deleteAreaSchema,
  chitsGroupValidator,
  getAllChitsGroupSchema,
  getAgentLeaderboardSchema,
  getFinancialsDetailSchema,
  deleteChitsGroupSchema,
  getCountriesSchema: Joi.object({
    search: Joi.string().allow('', null).optional()
  }),
  getStatesSchema: Joi.object({
    country_id: Joi.number().integer().required().messages({
      'any.required': 'Country ID is required'
    }),
    search: Joi.string().allow('', null).optional()
  }),
  districtValidator: Joi.object({
    id: Joi.string().uuid().optional(),
    district_name: placeName('District name'),
    country_id: Joi.number().integer().required().messages({
      'any.required': 'Country ID is required'
    }),
    state_id: Joi.number().integer().required().messages({
      'any.required': 'State ID is required'
    }),
    status: Joi.number().integer().optional()
  }),
  getAllDistrictSchema: Joi.object({
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    search: Joi.string().allow('', null).optional()
  }),
  cityValidator: Joi.object({
    id: Joi.string().uuid().optional(),
    city_name: placeName('City name'),
    // E2E-014 (2026-10-14): an Indian PIN code is exactly 6 digits (triage assumption D2, pending
    // owner confirmation). Still optional: blank / null is accepted as before.
    pin_code: Joi.string().trim().pattern(/^\d{6}$/).allow('', null).optional().messages({
      'string.pattern.base': 'PIN code must be exactly 6 digits',
      'string.base': 'PIN code must be exactly 6 digits'
    }),
    country_id: Joi.number().integer().required().messages({
      'any.required': 'Country ID is required'
    }),
    state_id: Joi.number().integer().required().messages({
      'any.required': 'State ID is required'
    }),
    district_id: Joi.string().uuid().required().messages({
      'any.required': 'District ID is required'
    }),
    status: Joi.number().integer().optional()
  }),
  getAllCitySchema: Joi.object({
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    search: Joi.string().allow('', null).optional()
  }),
  getDistrictsSchema: Joi.object({
    company_id: Joi.string().uuid().allow('', null).optional(),
    state_id: Joi.number().integer().required().messages({
      'any.required': 'State ID is required'
    }),
    search: Joi.string().allow('', null).optional()
  }),
  deleteCitySchema: Joi.object({
    id: Joi.string().uuid().required().messages({
      'any.required': 'City ID is required',
      'string.uuid': 'Invalid City ID format'
    })
  }),
  fetchStaticDropdownSchema: Joi.object({
    type_id: Joi.number().integer().required().messages({
      'any.required': 'Type ID is required',
      'number.base': 'Type ID must be a number'
    }),
    search: Joi.string().allow('', null).optional()
  }),
  lateJoinPreviewSchema: Joi.object({
    group_id: Joi.string().uuid().required(),
    enrollment_date: Joi.date().required(),
    payment_mode_id: Joi.number().integer().allow(null).optional()
  }),
  enrollmentValidator: Joi.object({
    id: Joi.number().integer().optional(),
    company_id: Joi.string().uuid().allow('', null).optional(),
    group_id: Joi.string().uuid().required(),
    group_position_number: Joi.number().integer().required(),
    enrollment_date: Joi.date().iso().required(),
    subscriber_id: Joi.number().integer().required(),
    payment_mode_id: Joi.number().integer().required(),
    business_agent_id: Joi.number().integer().allow(null).optional(),
    intimation_card_id: Joi.number().integer().required(),
    address_type: Joi.number().integer().allow(null).optional(),
    collection_agent_id: Joi.number().integer().allow(null).optional(),
    business_type_id: Joi.number().integer().required(),
    area_id: Joi.number().integer().required(),
    nominee_name: Joi.string().allow('', null).optional(),
    nominee_age: Joi.number().integer().allow(null).optional(),
    nominee_relation: Joi.string().allow('', null).optional(),
    nominee_door_number: Joi.string().allow('', null).optional(),
    nominee_city_id: Joi.string().uuid().allow(null).optional(),
    nominee_street_name: Joi.string().allow('', null).optional(),
    nominee_address: Joi.string().allow('', null).optional(),
    nominee_mobile_number: Joi.string().allow('', null).optional(),
    nominee_pincode: Joi.string().allow('', null).optional(),
    fill_subscriber_address_status: Joi.number().integer().valid(0, 1).optional(),
    late_join_penalty_type: Joi.number().integer().valid(0, 1, 2).allow(null).optional(),
    late_join_penalty_amount: Joi.number().min(0).allow(null).optional(),
    // Joint enrollment (new tickets only): up to 2 more holders besides the main holder.
    joint_holders: Joi.array().items(Joi.object({
      member_id: Joi.number().integer().required(),
      share_percent: Joi.number().greater(0).max(100).precision(2).required()
    })).max(2).optional().messages({ 'array.max': 'A ticket can have at most 3 holders (the main holder and 2 joint holders).' }),
    main_holder_share: Joi.number().greater(0).max(100).precision(2).optional()
  }),
  updateJointHoldersSchema: Joi.object({
    company_id: Joi.string().uuid().allow('', null).optional(),
    enrollment_id: Joi.number().integer().required(),
    // The full new list of joint holders (empty = back to a single-holder ticket).
    joint_holders: Joi.array().items(Joi.object({
      member_id: Joi.number().integer().required(),
      share_percent: Joi.number().greater(0).max(100).precision(2).required()
    })).max(2).required().messages({ 'array.max': 'A ticket can have at most 3 holders (the main holder and 2 joint holders).' }),
    main_holder_share: Joi.number().greater(0).max(100).precision(2).optional(),
    effective_date: Joi.date().iso().optional(),
    reason: Joi.string().trim().max(500).allow('', null).optional(),
    consent: Joi.boolean().valid(true).required().messages({
      'any.only': 'Confirm that every holder, old and new, has agreed to this change.',
      'any.required': 'Confirm that every holder, old and new, has agreed to this change.'
    })
  }),
  getEnrollmentSchema: Joi.object({
    company_id: Joi.string().uuid().allow('', null).optional(),
    min: Joi.number().integer().optional(),
    max: Joi.number().integer().optional(),
    search: Joi.string().allow('', null).optional(),
    from_date: Joi.date().iso().allow('', null).optional(),
    to_date: Joi.date().iso().allow('', null).optional(),
    month: Joi.number().integer().min(1).max(12).optional(),
    year: Joi.number().integer().optional(),
    group_id: Joi.string().uuid().allow('', null).optional(),
    business_agent_id: Joi.number().integer().allow(null).optional(),
    collection_agent_id: Joi.number().integer().allow(null).optional(),
    from_range: Joi.number().integer().min(0).allow(null, '').optional(),
    to_range: Joi.number().integer().min(0).allow(null, '').optional()
  }),
  deleteEnrollmentSchema: Joi.object({
    id: Joi.number().integer().required().messages({
      'any.required': 'Enrollment ID is required'
    })
  }),
  getPositionNumbersSchema: Joi.object({
    group_id: Joi.string().uuid().required()
  }),
  upcomingChitValidator: Joi.object({
    id: Joi.string().uuid().optional(),
    company_id: Joi.string().uuid().required().messages({
      'any.required': 'Company ID is required',
      'string.uuid': 'Invalid Company ID format'
    }),
    // E2E-047 (2026-10-14): group name, chit date, chit amount (> 0) and instalments (>= 1) are
    // required; blank values are rejected. Max chit amount = DECIMAL(10,2) column limit.
    group_name: Joi.string().trim().max(100).required().messages({
      'any.required': 'Group name is required',
      'string.empty': 'Group name is required',
      'string.max': 'Group name can be at most 100 characters'
    }),
    chit_date: Joi.date().iso().empty('').required().messages({
      'any.required': 'Chit date is required',
      'date.base': 'Chit date must be a valid date',
      'date.format': 'Chit date must be a valid date'
    }),
    status: Joi.number().integer().min(0).allow(null).optional(),
    chit_amount: Joi.number().precision(2).empty('').greater(0).max(99999999.99).required().messages({
      'any.required': 'Chit amount is required',
      'number.base': 'Chit amount must be a number',
      'number.greater': 'Chit amount must be more than 0',
      'number.max': 'Chit amount cannot be more than 9,99,99,999.99'
    }),
    no_of_installments: Joi.number().integer().empty('').min(1).max(1000).required().messages({
      'any.required': 'Number of installments is required',
      'number.base': 'Number of installments must be a whole number',
      'number.integer': 'Number of installments must be a whole number',
      'number.min': 'Number of installments must be at least 1',
      'number.max': 'Number of installments cannot be more than 1000'
    }),
    remarks: Joi.string().max(255).allow('', null).optional().messages({
      'string.max': 'Remarks can be at most 255 characters'
    })
  }).unknown(true),
  getAllUpcomingChitSchema: Joi.object({
    company_id: Joi.string().uuid().allow('', null).optional(),
    status: Joi.number().integer().allow(null).optional(),
    chit_date: Joi.date().iso().allow('', null).optional(),
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    search: Joi.string().allow('', null).optional()
  }),
  deleteUpcomingChitSchema: Joi.object({
    id: Joi.string().uuid().required().messages({
      'any.required': 'Upcoming Chit ID is required',
      'string.uuid': 'Invalid Upcoming Chit ID format'
    })
  }),
  updateFavoritesSchema: Joi.object({
    // E2E-041: still accepted (web + mobile send them) but the account comes from the token.
    user_id: Joi.alternatives().try(Joi.string(), Joi.number()).optional(),
    type: Joi.number().integer().valid(1, 2, 3).optional(),
    is_favorites: Joi.alternatives().try(
      Joi.array().items(Joi.alternatives().try(Joi.number(), Joi.string())),
      Joi.number(),
      Joi.string()
    ).required()
  }),
  getGroupMembersSchema: Joi.object({
    group_id: Joi.string().uuid().required().messages({
      'any.required': 'Group ID is required',
      'string.uuid': 'Invalid Group ID format'
    }),
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    filter_unwon: Joi.boolean().optional()
  }),
  suitFileInformationValidator: Joi.object({
    id: Joi.string().uuid().optional(),
    company_id: Joi.string().uuid().required(),
    group_id: Joi.string().uuid().required(),
    ticket_number: Joi.number().integer().allow(null).optional(),
    subscriber_id: Joi.number().integer().required(),
    court_name: Joi.string().allow('', null).optional(),
    advocate_name: Joi.string().allow('', null).optional(),
    suit_cause: Joi.string().allow('', null).optional(),
    suit_no: Joi.string().allow('', null).optional(),
    suit_file_date: Joi.date().iso().allow('', null).optional(),
    // E2E-048 (2026-10-14): principal must be more than 0 when given; the other amounts cannot be
    // negative. Max = DECIMAL(15,2) column limit.
    principle_amount: Joi.number().precision(2).greater(0).max(9999999999999.99).allow(null).optional().messages({
      'number.base': 'Principal amount must be a number',
      'number.greater': 'Principal amount must be more than 0',
      'number.max': 'Principal amount is too large'
    }),
    cost_of_legal_amount: Joi.number().precision(2).min(0).max(9999999999999.99).allow(null).optional().messages({
      'number.min': 'Legal cost cannot be negative'
    }),
    inc_charges: Joi.number().precision(2).min(0).max(9999999999999.99).allow(null).optional().messages({
      'number.min': 'Charges cannot be negative'
    }),
    interest_amount: Joi.number().precision(2).min(0).max(9999999999999.99).allow(null).optional().messages({
      'number.min': 'Interest amount cannot be negative'
    }),
    claim_amount: Joi.number().precision(2).min(0).max(9999999999999.99).allow(null).optional().messages({
      'number.min': 'Claim amount cannot be negative'
    }),
    legal_notice_date: Joi.date().iso().allow('', null).optional()
  }),
  getAllSuitFileInformationSchema: Joi.object({
    company_id: Joi.string().uuid().allow('', null).optional(),
    group_id: Joi.string().uuid().allow('', null).optional(),
    subscriber_id: Joi.number().integer().allow(null).optional(),
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    search: Joi.string().allow('', null).optional()
  }),
  deleteSuitFileInformationSchema: Joi.object({
    id: Joi.string().uuid().required(),
    company_id: Joi.string().uuid().allow('', null).optional()
  }),
  auctionValidator: Joi.object({
    id: Joi.string().uuid().optional(),
    company_id: Joi.string().uuid().required(),
    group_id: Joi.string().uuid().required(),
    ticket_number: Joi.number().integer().allow(null).optional(),
    bidder_id: Joi.number().integer().allow(null).optional(),
    winners: Joi.array().items(Joi.object({
      bidder_id: Joi.number().integer().required(),
      ticket_number: Joi.number().integer().allow(null).optional()
    })).optional(),
    auction_number: Joi.number().integer().allow(null).optional(),
    auction_date: Joi.date().iso().allow('', null).optional(),
    due_date: Joi.date().iso().allow('', null).optional(),
    next_auction_date: Joi.date().iso().allow('', null).optional(),
    bid_amount: Joi.number().precision(2).allow(null).optional(),
    gst_number_percentage: Joi.number().precision(2).min(0).max(100).allow(null).optional().messages({
      'number.min': 'GST % cannot be negative',
      'number.max': 'GST % cannot exceed 100',
    }),
    pb_bo_proxy: Joi.string().allow('', null).optional(),
    minutes_filing_date: Joi.date().iso().allow('', null).optional(),
    installments: Joi.number().integer().allow(null).optional(),
    chit_amount: Joi.number().precision(2).allow(null).optional(),
    bid_loss: Joi.number().precision(2).allow(null).optional(),
    bid_payable: Joi.number().precision(2).allow(null).optional(),
    company_commission: Joi.number().precision(2).allow(null).optional(),
    gst_amount: Joi.number().precision(2).allow(null).optional(),
    dividend_payable: Joi.number().precision(2).allow(null).optional(),
    subscription_amount: Joi.number().precision(2).allow(null).optional(),
    dividend: Joi.number().precision(2).allow(null).optional(),
    net_payable: Joi.number().precision(2).allow(null).optional()
  }),
  getAllAuctionsSchema: Joi.object({
    company_id: Joi.string().uuid().required(),
    group_id: Joi.string().uuid().allow('', null).optional(),
    bidder_id: Joi.number().integer().allow(null).optional(),
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    search: Joi.string().allow('', null).optional(),
    // L-BE 2-BE1 (optional, additive): inclusive date range on auction_date and a sort direction.
    date_from: txv.dateOnly(),
    date_to: txv.dateOnly(),
    sort: txv.sortDirection()
  }).custom(txv.newListKeysRule(['date_from', 'date_to', 'sort'], 5000)),

  // Auction Progress (sheet row 36): optional group filter and name search; the company is read from the token.
  getAuctionProgressSchema: Joi.object({
    group_id: Joi.string().uuid().allow('', null).optional(),
    search: Joi.string().max(100).allow('', null).optional()
  }),

  deleteAuctionSchema: Joi.object({
    id: Joi.string().uuid().required(),
    company_id: Joi.string().uuid().allow('', null).optional()
  }),
  getAgentTargetSchema: Joi.object({
    agent_type_id: Joi.number().integer().valid(16, 18).required().messages({
      'any.required': 'Type ID is required (16 - Business Agent, 18 - Collection Agent)',
      'any.only': 'Invalid agent type ID. Must be 16 or 18.'
    }),
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    search: Joi.string().allow('', null).optional()
  }),
  getAgentEnrollmentsSchema: Joi.object({
    agent_type_id: Joi.number().integer().valid(16, 18).required(),
    agent_id: Joi.number().integer().required(),
    group_id: Joi.string().uuid().allow('', null).optional(),
    position: Joi.string().valid('PS', 'NPS').allow('', null).optional(),
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    search: Joi.string().allow('', null).optional()
  }),
  getAllAgentTargetEntrySchema: Joi.object({
    agent_type_id: Joi.number().integer().valid(16, 18).optional(),
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    search: Joi.string().allow('', null).optional()
  }),
  storeOrUpdateAgentTargetEntrySchema: Joi.object({
    id: Joi.string().uuid().optional(),
    company_id: Joi.string().uuid().allow('', null).optional(),
    agent_type_id: Joi.number().integer().valid(16, 18).required(),
    agent_id: Joi.number().integer().required(),
    target_amount: Joi.number().precision(2).required(),
    from_date: Joi.date().iso().allow('', null).optional(),
    to_date: Joi.date().iso().allow('', null).optional(),
    due_amount: Joi.number().precision(2).allow('', null).optional()
  }),
  getFilteredMembersByGroupAndAgentSchema: Joi.object({
    company_id: Joi.string().uuid().allow('', null).optional(),
    agent_type_id: Joi.number().integer().valid(16, 18).required(),
    agent_id: Joi.number().integer().allow('', null).optional(),
    group_id: Joi.string().uuid().allow('', null).optional(),
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional()
  }),
  transferAgentUpdateSchema: Joi.object({
    member_id: Joi.any().required(),
    agent_type_id: Joi.number().integer().valid(16, 18).required(),
    new_agent_id: Joi.number().integer().required()
  }),
  getAllGroupUnderStaticListsSchema: Joi.object({
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    search: Joi.string().allow('', null).optional(),
    account_group_id: Joi.number().integer().allow(null).optional()
  }),
  getAllAccountTreeSchema: Joi.object({
    group_under_id: Joi.number().integer().allow(null).optional(),
    search: Joi.string().allow('', null).optional(),
    company_id: Joi.string().uuid().allow('', null).optional()
  }),
  getByIdSchema: Joi.object({
    id: Joi.any().required()
  }),
  groupUnderStaticListValidator: Joi.object({
    id: Joi.number().integer().optional(),
    name: Joi.string().required(),
    group_under_id: Joi.number().integer().allow(null).optional(),
    // E2E-038 (2026-10-14): display order is 0 or more.
    account_order: Joi.number().integer().min(0).max(9999).allow(null).optional().messages({
      'number.base': 'Display order must be a whole number',
      'number.integer': 'Display order must be a whole number',
      'number.min': 'Display order cannot be negative',
      'number.max': 'Display order cannot be more than 9999'
    }),
    type: Joi.number().integer().optional()
  }),
  deleteGroupUnderStaticListSchema: Joi.object({
    id: Joi.number().integer().required()
  }),
  storeOrUpdateAccountCreationDetailSchema: Joi.object({
    id: Joi.number().integer().optional(),
    company_id: Joi.string().uuid().allow('', null).optional(),
    account_name: Joi.string().required(),
    account_group_id: Joi.number().integer().allow(null).optional(),
    person_name: Joi.string().allow('', null).optional(),
    address_line_one: Joi.string().allow('', null).optional(),
    address_line_two: Joi.string().allow('', null).optional(),
    address_line_three: Joi.string().allow('', null).optional(),
    pin_code: Joi.string().allow('', null).optional(),
    mobile: Joi.string().allow('', null).optional(),
    email: Joi.string().email({ tlds: { allow: false } }).allow('', null).optional(),
    hsn_code: Joi.string().allow('', null).optional(),
    tin_number: Joi.string().allow('', null).optional(),
    mfl_number: Joi.string().allow('', null).optional(),
    gst_number: Joi.string().allow('', null).optional(),
    pan_number: Joi.string().allow('', null).optional(),
    igst_percentage: Joi.number().precision(2).allow(null).optional(),
    cgst_percentage: Joi.number().precision(2).allow(null).optional(),
    sgst_percentage: Joi.number().precision(2).allow(null).optional(),
    opening_balance: Joi.number().precision(2).allow(null).optional(),
    cr_dr_status: Joi.number().integer().allow(null).optional(),
    action_status: Joi.number().integer().allow(null).optional(),
    created_by: Joi.string().allow('', null).optional(),
    updated_by: Joi.string().allow('', null).optional()
  }),
  deleteAccountCreationDetailSchema: Joi.object({
    id: Joi.number().integer().required()
  }),
  bulkEditAccountCreationDetailsSchema: Joi.object({
    accounts: Joi.array().items(Joi.object({
      id: Joi.number().integer().required(),
      company_id: Joi.string().uuid().allow('', null).optional(),
      account_name: Joi.string().allow('', null).optional(),
      account_group_id: Joi.number().integer().allow(null).optional(),
      person_name: Joi.string().allow('', null).optional(),
      address_line_one: Joi.string().allow('', null).optional(),
      address_line_two: Joi.string().allow('', null).optional(),
      address_line_three: Joi.string().allow('', null).optional(),
      pin_code: Joi.string().allow('', null).optional(),
      mobile: Joi.string().allow('', null).optional(),
      email: Joi.string().email({ tlds: { allow: false } }).allow('', null).optional(),
      hsn_code: Joi.string().allow('', null).optional(),
      tin_number: Joi.string().allow('', null).optional(),
      mfl_number: Joi.string().allow('', null).optional(),
      gst_number: Joi.string().allow('', null).optional(),
      pan_number: Joi.string().allow('', null).optional(),
      igst_percentage: Joi.number().precision(2).allow(null).optional(),
      cgst_percentage: Joi.number().precision(2).allow(null).optional(),
      sgst_percentage: Joi.number().precision(2).allow(null).optional(),
      opening_balance: Joi.number().precision(2).allow(null).optional(),
      cr_dr_status: Joi.number().integer().allow(null).optional(),
      action_status: Joi.number().integer().allow(null).optional(),
      created_by: Joi.string().allow('', null).optional(),
      updated_by: Joi.string().allow('', null).optional()
    })).required()
  }),
  selfChitValidator: Joi.object({
    id: Joi.string().uuid().optional(),
    group_id: Joi.string().uuid().required(),
    slot_id: Joi.number().integer().required()
  }),
  getAllSelfChitSchema: Joi.object({
    company_id: Joi.string().uuid().allow('', null).optional(),
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional()
  }),
  deleteSelfChitSchema: Joi.object({
    id: Joi.string().uuid().required()
  }),
  configureBusinessAgentCommissionValidator: Joi.object({
    id: Joi.string().uuid().optional(),
    group_id: Joi.string().uuid().required(),
    business_agent_id: Joi.number().integer().required(),
    member_id: Joi.number().integer().required(),
    commission_amount: Joi.number().precision(2).min(0).required(),
    status: Joi.number().integer().valid(1, 2, 3).optional()
  }),
  getAllConfigureBusinessAgentCommissionSchema: Joi.object({
    group_id: Joi.string().uuid().optional(),
    business_agent_id: Joi.number().integer().optional(),
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional()
  }),
  deleteConfigureBusinessAgentCommissionSchema: Joi.object({
    id: Joi.string().uuid().required()
  }),
  historyBusinessAgentValidator: Joi.object({
    id: Joi.string().uuid().optional(),
    configure_business_agent_id: Joi.string().uuid().required(),
    description: Joi.string().allow('', null).optional(),
    upload_document: Joi.string().allow('', null).optional(),
    paid_amount: Joi.number().precision(2).positive().required(),
    // The payout leaves this account: 1 Cash, 2 UPI, 3 Bank (the service checks the account's type).
    account_id: Joi.number().integer().required(),
    payment_mode: Joi.number().integer().valid(1, 2, 3).required(),
    // Kept as a 'YYYY-MM-DD' string: Joi.date() would turn it into a Date and risk an IST day shift.
    paid_date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
    cash_notes: cashNotes,
    override_reason: Joi.string().allow('', null).optional()
  }),
  getAllHistoryBusinessAgentSchema: Joi.object({
    configure_business_agent_id: Joi.string().uuid().required(),
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional()
  }),
  // Agent Commission Payment List (company-wide). No company_id here: it comes from the token.
  getAllCompanyHistoryBusinessAgentSchema: Joi.object({
    from_date: Joi.date().iso().raw().allow('', null).optional(),
    to_date: Joi.date().iso().raw().allow('', null).optional(),
    status: Joi.string().valid('active', 'cancelled', 'both').default('active'),
    business_agent_id: Joi.number().integer().min(1).allow('', null).optional(),
    min: Joi.number().integer().min(0).max(1000000).default(0),
    max: Joi.number().integer().min(1).max(5000).default(20)
  }),
  deleteHistoryBusinessAgentSchema: Joi.object({
    id: Joi.string().uuid().required(),
    reason: Joi.string().allow('', null).optional(),
    override_reason: Joi.string().allow('', null).optional()
  }),
  getBusinessAgentCommissionSummarySchema: Joi.object({
    company_id: Joi.string().uuid().allow('', null).optional(),
    business_agent_id: Joi.number().integer().optional(),
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional()
  }),
  getHistoryByGroupIdSchema: Joi.object({
    company_id: Joi.string().uuid().allow('', null).optional(),
    group_id: Joi.string().uuid().required(),
    business_agent_id: Joi.number().integer().optional(),
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional()
  }),
  getBusinessAgentChitDetailSchema: Joi.object({
    configure_business_agent_id: Joi.string().uuid().optional(),
    group_id: Joi.string().uuid().optional(),
    member_id: Joi.number().integer().optional(),
    business_agent_id: Joi.number().integer().optional()
  }),
  updateCollectionSubmissionStatusSchema: Joi.object({
    id: Joi.string().uuid().required(),
    status: Joi.number().integer().valid(0, 1, 2, 3).required(),
    account_id: Joi.number().integer().allow(null).optional()
  }),
  getAdvancesByMemberSchema: Joi.object({
    member_id: Joi.number().integer().required()
  }),
  applyAdvanceSchema: Joi.object({
    member_advance_id: Joi.number().integer().required(),
    chits_installment_id: Joi.string().uuid().required(),
    amount: Joi.number().precision(2).positive().required()
  }),
  getAllCollectionSubmissionsSchema: Joi.object({
    collection_agent_id: Joi.number().integer().optional(),
    type: Joi.number().integer().valid(1, 2, 3, 4).required(),
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    from_date: Joi.date().iso().optional(),
    to_date: Joi.date().iso().optional(),
    group_id: Joi.string().uuid().optional(),
    // Optional filter (1 cash, 2 UPI, 3 cheque, 4 bank, 5 others). The apps never send it.
    payment_mode: Joi.number().integer().valid(1, 2, 3, 4, 5).optional()
  }),
  galleryValidator: Joi.object({
    id: Joi.alternatives().try(Joi.string().uuid(), Joi.string(), Joi.number()).optional(),
    gallery_image: Joi.string().required(),
    status: Joi.number().integer().valid(0, 1).optional()
  }),
  getAllGallerySchema: Joi.object({
    company_id: Joi.alternatives().try(Joi.string().uuid(), Joi.string(), Joi.number()).optional(),
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    status: Joi.number().integer().valid(0, 1).optional()
  }),
  deleteGallerySchema: Joi.object({
    id: Joi.alternatives().try(Joi.string().uuid(), Joi.string(), Joi.number()).required().messages({
      'any.required': 'Gallery ID is required'
    })
  }),
  getMemberDocumentsAdminSchema: Joi.object({
    group_id: Joi.string().uuid().required(),
    member_id: Joi.number().integer().required()
  }),
  verifyMemberDocumentSchema: Joi.object({
    member_id: Joi.number().integer().required(),
    group_id: Joi.string().uuid().required(),
    document_type: Joi.string().valid(
      'aadhar', 'aadhaar', 'aadhaar_card',
      'pan_card', 'pan',
      'bank_statement', 'bank_id',
      'photos', 'photo',
      'bond_paper_100', 'bond_paper',
      'pay_slips', 'pay_slip', 'salary_slips',
      'id_cards', 'id_card', 'employee_card',
      'property_documents', 'property_documents_xerox',
      'cheques', 'cheque',
      'upi_details',
      'certificates'
    ).required(),
    status: Joi.number().integer().valid(1, 2).required(),
    rejection_reason: Joi.string().allow('', null).when('status', {
      is: 2,
      then: Joi.required()
    })
  }),
  storeOrUpdateFixedSchemeSchema: Joi.object({
    id: Joi.string().uuid().optional(),
    title: Joi.string().required(),
    scheme_type: Joi.number().valid(62, 63, 64, 65).required(),
    months_count: Joi.number().required(),
    members_count: Joi.number().required(),
    description: Joi.string().allow('', null).optional(),
    status: Joi.number().integer().valid(0, 1).optional(),
    company_profit: Joi.alternatives().try(Joi.number(), Joi.string()).allow('', null).optional(),
    
    chit_value: Joi.when('scheme_type', { is: 63, then: Joi.alternatives().try(Joi.number(), Joi.string()).required(), otherwise: Joi.any().optional() }),
    adding_percentage: Joi.when('scheme_type', { is: 63, then: Joi.alternatives().try(Joi.number(), Joi.string()).required(), otherwise: Joi.any().optional() }),
    company_percentage: Joi.when('scheme_type', { is: 63, then: Joi.number().precision(2).min(0).max(99).required().messages({ 'number.min': 'Company percentage cannot be negative', 'number.max': 'Company percentage cannot exceed 99%' }), otherwise: Joi.any().optional() }),
    installment: Joi.any().optional(),
    company_chit: Joi.any().optional(),

    prices: Joi.when('scheme_type', {
      is: Joi.valid(62, 64, 65),
      then: Joi.array().items(Joi.object({
          month: Joi.number().required(),
          withdrawn: Joi.any().optional(),
          not_withdrawn: Joi.any().optional(),
          chit_amount: Joi.any().optional(),
          installment: Joi.any().optional(),
          monthly_subscription: Joi.any().optional(),
          net_received: Joi.any().optional()
      })).length(Joi.ref('months_count')).required(),
      otherwise: Joi.any().optional()
    })
  }),
  updateChitsGroupStatusSchema: Joi.object({
    id: Joi.string().uuid().required().messages({
      'any.required': 'Chits Group ID is required',
      'string.uuid': 'Invalid Chits Group ID format'
    }),
    chits_group_status: Joi.number().integer().valid(0, 1, 2).optional()
  }),
  getBusinessListUnderMembersSchema: Joi.object({
    business_agent_id: Joi.number().integer().optional(),
    member_id: Joi.number().integer().optional(),
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    search: Joi.string().allow('', null).optional()
  }),
  
  // RBAC & Staff Validations
  roleValidator: Joi.object({
    id: Joi.string().uuid().optional(),
    name: Joi.string().required().messages({
      'any.required': 'Role name is required',
      'string.empty': 'Role name cannot be empty'
    }),
    description: Joi.string().allow('', null).optional(),
    permissions: Joi.object().optional(),
    status: Joi.valid(0, 1, true, false, '0', '1', 'true', 'false').optional()
  }),
  getAllRoleSchema: Joi.object({
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    search: Joi.string().allow('', null).optional()
  }),
  deleteRoleSchema: Joi.object({
    id: Joi.string().uuid().required()
  }),
  
  staffValidator: Joi.object({
    id: Joi.string().uuid().optional(),
    name_prefix: Joi.number().integer().allow(null).optional(),
    first_name: Joi.string().required().messages({
      'any.required': 'First name is required',
      'string.empty': 'First name cannot be empty'
    }),
    last_name: Joi.string().allow('', null).optional(),
    // Needed to add a user (sheet row 151); an older user saved without one can still be edited.
    mobile_number: Joi.when('id', {
      is: Joi.exist(),
      then: Joi.string().allow('', null).optional(),
      otherwise: Joi.string().trim().pattern(/^\d{10}$/).required().messages({
        'any.required': 'Mobile number is required',
        'string.empty': 'Mobile number is required',
        'string.pattern.base': 'Mobile number must be 10 digits'
      })
    }),
    role_id: Joi.string().uuid().required().messages({
      'any.required': 'Role is required',
      'string.base': 'Role is required'
    }),
    password: Joi.string().min(6).when('id', {
      is: Joi.exist(),
      then: Joi.optional(),
      otherwise: Joi.required().messages({ 'any.required': 'Password is required' })
    }),
    is_active: Joi.boolean().optional(),
  }),
  getAllStaffSchema: Joi.object({
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    search: Joi.string().allow('', null).optional()
  }),
  deleteStaffSchema: Joi.object({
    id: Joi.string().uuid().required()
  }),
  staffChangePasswordSchema: Joi.object({
    member_id: Joi.string().uuid().required(),
    new_password: Joi.string().min(8).required()
  }),
  registerTokenSchema: Joi.object({
    fcm_token: Joi.string().allow('', null).optional(),
    device_token: Joi.string().allow('', null).optional(),
    fcmToken: Joi.string().allow('', null).optional(),
    deviceToken: Joi.string().allow('', null).optional(),
    push_token: Joi.string().allow('', null).optional(),
    pushToken: Joi.string().allow('', null).optional(),
    token: Joi.string().allow('', null).optional(),
    platform_type: Joi.alternatives().try(
      Joi.number().integer().valid(1, 2, 3),
      Joi.string().valid('1', '2', '3', 'android', 'ios', 'web', 'other')
    ).optional().allow('', null),
    device_id: Joi.string().optional().allow('', null),
    device_details: Joi.alternatives().try(Joi.string(), Joi.object()).optional().allow('', null)
  }),
  getAdminNotificationHistorySchema: Joi.object({
    min: Joi.number().integer().min(0).optional().default(0),
    max: Joi.number().integer().min(1).optional().default(20),
    search: Joi.string().allow('', null).optional()
  }),
  // Bug 2026-11-03 (sent-notifications-history): the office's SENT notifications, one row per send.
  // min = offset, max = page size (same meaning as getAdminNotificationHistorySchema). source: 'manual' (default) = sends
  // typed in the Push Notifications screen; 'all' = also the automatic notifications the system sends (payment received, ...).
  getSentNotificationHistorySchema: Joi.object({
    min: Joi.number().integer().min(0).max(1000000).optional().default(0),
    max: Joi.number().integer().min(1).max(200).optional().default(20),
    search: Joi.string().trim().max(200).allow('', null).optional(),
    source: Joi.string().valid('manual', 'all').optional().default('manual')
  }),
  sendManualNotificationSchema: Joi.object({
    target_type: Joi.string().valid('ALL', 'GROUP', 'SPECIFIC_MEMBER').required(),
    target_id: Joi.string().allow(null, '').optional(),
    title: Joi.string().required(),
    body: Joi.string().required(),
    data_payload: Joi.object().optional(),
  }),
  // P2b2 (2026-10-25). Unknown keys stay allowed: only the web sends this and the route had no Joi before.
  getInstallmentsByGroupSchema: Joi.object({
    group_id: Joi.string().uuid().required(),
    enrollment_id: Joi.number().integer().min(1).allow(null, '').optional(),
    member_id: Joi.number().integer().min(1).allow(null, '').optional(),
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).max(1000).optional(),
  }).unknown(true),
  storeDirectPaymentSchema: Joi.object({
    // A charges-only receipt names the ticket (enrollment_id) instead of an instalment.
    chits_installment_id: Joi.string().uuid().optional(),
    enrollment_id: Joi.number().integer().optional(),
    charges: Joi.array().items(Joi.object({
      ticket_charge_id: Joi.number().integer().required(),
      amount: Joi.number().min(0).required(),
    })).optional(),
    received_amount: Joi.number().min(0).required(),
    penalty_paid: Joi.number().min(0).optional(),
    payment_date: Joi.date().iso().optional(),
    // SEC-P6: only the modes a cashier can pick (1 cash, 2 UPI, 3 cheque, 4 bank, 5 others); 6 to 8 are written by the system.
    payment_mode: Joi.number().integer().valid(1, 2, 3, 4, 5).optional(),
    // SEC-P6: customer_payments.transaction_reference and cheque_number are VARCHAR(255); narration is TEXT (capped at 1000 here).
    transaction_reference: Joi.string().trim().max(255).allow('', null).optional(),
    cash_amount: Joi.number().min(0).optional(),
    cash_account_id: Joi.number().integer().allow(null).optional(),
    cash_notes: cashNotes,
    override_reason: Joi.string().allow('', null).optional(),
    upi_amount: Joi.number().min(0).optional(),
    upi_account_id: Joi.number().integer().allow(null).optional(),
    bank_amount: Joi.number().min(0).optional(),
    bank_account_id: Joi.number().integer().allow(null).optional(),
    cheque_number: Joi.string().trim().max(255).allow('', null).optional(),
    cheque_date: Joi.date().iso().allow('', null).optional(),
    narration: Joi.string().trim().max(1000).allow('', null).optional(),
    // Joint tickets (sheet row 27): the holder (members.id) who is paying; checked against the ticket's holders.
    payer_member_id: Joi.number().integer().allow(null).optional(),
    // The mode picked for money into a bank account (sheet row 147): it tells a cheque, a D.D. and an RTGS/NEFT apart.
    receipt_mode: Joi.string().valid('CHEQUE', 'DD', 'RTGS_NEFT').allow(null).optional()
  }),
  getMemberDocumentsAdminSchema: Joi.object({
    group_id: Joi.string().uuid().required(),
    member_id: Joi.number().integer().required()
  }),
  verifyMemberDocumentSchema: Joi.object({
    member_id: Joi.number().integer().required(),
    group_id: Joi.string().uuid().required(),
    document_type: Joi.string().valid(
      'aadhar', 'aadhaar', 'aadhaar_card',
      'pan_card', 'pan',
      'bank_statement', 'bank_id',
      'photos', 'photo',
      'bond_paper_100', 'bond_paper',
      'pay_slips', 'pay_slip', 'salary_slips',
      'id_cards', 'id_card', 'employee_card',
      'property_documents', 'property_documents_xerox',
      'cheques', 'cheque',
      'upi_details',
      'certificates'
    ).required(),
    status: Joi.number().integer().valid(0, 1, 2).required()
  }),
  getAllReceiptsSchema: Joi.object({
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    source: Joi.string().valid('direct', 'collection_agent').optional(),
    group_id: Joi.string().uuid().optional(),
    member_id: Joi.number().integer().optional(),
    collection_agent_id: Joi.number().integer().optional(),
    payment_mode: Joi.number().integer().optional(),
    date_from: Joi.date().iso().optional(),
    date_to: Joi.date().iso().optional(),
    search: Joi.string().allow('', null).optional(),
    status: Joi.string().valid('active', 'cancelled', 'all').optional(),
    // L-BE spec 4 B6 (optional, additive): Payment Mode filter and receipt series / number range.
    mode: Joi.string().uppercase().valid('CASH', 'CHEQUE', 'UPI', 'RTGS_NEFT', 'DD', 'BP_ADJ', 'BID_ADV', 'ADV_RCT_ADJ', 'MIXED', 'OTHERS', 'SPLIT').allow('', null).optional(),
    receipt_series: Joi.string().trim().max(40).allow('', null).optional(),
    receipt_from: Joi.number().integer().min(0).max(2000000000).allow('', null).optional(),
    receipt_to: Joi.number().integer().min(0).max(2000000000).allow('', null).optional()
  }).custom(txv.receiptNumberRule),
  updateBusinessDateSchema: Joi.object({
    business_date: Joi.date().iso().required(),
    reason: Joi.string().required(),
    remarks: Joi.string().allow('', null).optional()
  }),
  updateSchedulerModeSchema: Joi.object({
    scheduler_mode: Joi.string().valid('AUTOMATIC', 'MANUAL').required(),
    reason: Joi.string().required(),
    remarks: Joi.string().allow('', null).optional()
  }),
  getAllCustomerVisitsSchema: Joi.object({
    min: Joi.number().integer().min(0).optional().default(0),
    max: Joi.number().integer().min(1).optional().default(10),
    search: Joi.string().allow('', null).optional(),
    status: Joi.number().integer().valid(0, 1, 3).optional()
  }),
  getCustomerVisitByIdSchema: Joi.object({
    id: Joi.number().integer().required()
  }),
  updateCustomerVisitStatusSchema: Joi.object({
    id: Joi.number().integer().required(),
    customer_vistor_status: Joi.number().integer().valid(0, 1, 3).required()
  }),
  getMemberReferralsSchema: Joi.object({
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    search: Joi.string().allow('', null).optional(),
    status: Joi.number().integer().valid(0, 1, 2).allow(null).optional()
  }),
  updateMemberReferralStatusSchema: Joi.object({
    referral_id: Joi.string().uuid().required().messages({
      'any.required': 'Referral id is required',
      'string.guid': 'Invalid referral id'
    }),
    status: Joi.number().integer().valid(0, 1, 2).required().messages({
      'any.required': 'Status is required',
      'any.only': 'Invalid status. Must be 0 (Pending), 1 (Accepted) or 2 (Declined).'
    })
  }),
  companySetupSchema: Joi.object({
    company_name: Joi.string().allow('', null).optional(),
    company_address: Joi.string().allow('', null).optional(),
    bank_name: Joi.string().allow('', null).optional(),
    gst_percentage: Joi.number().precision(2).allow(null).optional(),
    gst_number: Joi.string().allow('', null).optional(),
    gst_type: Joi.number().integer().allow(null).optional(),
    pan_number: Joi.string().allow('', null).optional(),
    sac_code: Joi.string().allow('', null).optional(),
    cheque_return_charges: Joi.number().precision(2).allow(null).optional(),
    enrollment_charges: Joi.number().precision(2).allow(null).optional(),
    notice_charges: Joi.number().precision(2).allow(null).optional(),
    transaction_lock_days: Joi.number().integer().min(0).allow(null).optional(),
    late_join_grace_days: Joi.number().integer().min(0).allow(null).optional(),
    rect_print_format: Joi.number().integer().allow(null).optional(),
    latitude: Joi.string().allow('', null).optional(),
    longitude: Joi.string().allow('', null).optional(),
    location: Joi.string().allow('', null).optional(),
    foreman_name: Joi.string().allow('', null).optional(),
    foreman_father_name: Joi.string().allow('', null).optional(),
    foreman_address: Joi.string().allow('', null).optional(),
    cin: Joi.string().allow('', null).optional(),
    place: Joi.string().allow('', null).optional(),
    registrar_office_address: Joi.string().allow('', null).optional(),
  }),
  getPlatformTermsPrivacySchema: Joi.object({
    type: Joi.number().integer().valid(1, 2).required().messages({
      'any.required': 'Type is required (1 - Terms and Conditions, 2 - Privacy Policy)',
      'any.only': 'Invalid type. Must be 1 (Terms) or 2 (Privacy Policy).'
    })
  }),
  storeOrUpdatePlatformTermsPrivacySchema: Joi.object({
    type: Joi.number().integer().valid(1, 2).required().messages({
      'any.required': 'Type is required (1 - Terms and Conditions, 2 - Privacy Policy)',
      'any.only': 'Invalid type. Must be 1 (Terms) or 2 (Privacy Policy).'
    }),
    content: Joi.string().allow('', null).required().messages({
      'any.required': 'Content is required'
    })
  }),
  // App version / force update
  checkAppVersionSchema: Joi.object({
    platform: appPlatform.required(),
    current_version: appVersion.required()
  }),
  storeOrUpdateAppVersionSchema: Joi.object({
    platform: appPlatform.required(),
    latest_version: appVersion.optional(),
    min_supported_version: appVersion.optional(),
    force_update: Joi.boolean().optional(),
    store_url: Joi.string().uri().max(500).allow('', null).optional(),
    update_message: Joi.string().max(1000).allow('', null).optional()
  }).or('latest_version', 'min_supported_version', 'force_update', 'store_url', 'update_message'),
  storeOrUpdatePlatformSupportContactSchema: Joi.object({
    id: Joi.number().integer().optional(),
    address: Joi.string().allow('', null).optional(),
    phone_numbers: Joi.array().items(Joi.string().allow('', null)).allow(null).optional(),
    emails: Joi.array().items(Joi.string().email({ tlds: { allow: false } }).allow('', null)).allow(null).optional(),
    website_link: Joi.string().allow('', null).optional(),
    social_media_links: Joi.object().unknown(true).allow(null).optional()
  }),
  storeOrUpdatePlatformSupportFaqSchema: Joi.object({
    id: Joi.number().integer().optional(),
    question: Joi.string().required().messages({
      'any.required': 'Question is required',
      'string.empty': 'Question cannot be empty'
    }),
    answer: Joi.string().required().messages({
      'any.required': 'Answer is required',
      'string.empty': 'Answer cannot be empty'
    }),
    sort_order: Joi.number().integer().optional()
  }),
  deletePlatformSupportFaqSchema: Joi.object({
    id: Joi.number().integer().required().messages({
      'any.required': 'FAQ ID is required'
    })
  }),
  sendDeleteAccountOtpSchema: Joi.object({
    user_id: Joi.alternatives().try(Joi.string(), Joi.number()).optional(),
    mobile: Joi.alternatives().try(Joi.string(), Joi.number()).optional(),
    user_code: Joi.alternatives().try(Joi.string(), Joi.number()).optional(),
    password: Joi.string().required().messages({
      'any.required': 'Password is required',
      'string.empty': 'Password cannot be empty'
    })
  }).or('user_id', 'mobile', 'user_code'),
  verifyDeleteAccountOtpSchema: Joi.object({
    user_id: Joi.alternatives().try(Joi.string(), Joi.number()).optional(),
    mobile: Joi.alternatives().try(Joi.string(), Joi.number()).optional(),
    user_code: Joi.alternatives().try(Joi.string(), Joi.number()).optional(),
    otp: Joi.alternatives().try(Joi.string(), Joi.number()).required().messages({
      'any.required': 'OTP is required',
      'string.empty': 'OTP cannot be empty'
    })
  }).or('user_id', 'mobile', 'user_code'),
  storeOrUpdateBannerSchema: Joi.object({
    id: Joi.number().integer().optional(),
    banner_type: Joi.number().integer().valid(1, 2).optional(),
    banner_image: Joi.string().allow('', null).optional(),
    banner_start_date: Joi.string().allow('', null).optional(),
    banner_end_date: Joi.string().allow('', null).optional(),
    status: Joi.number().integer().valid(0, 1).optional(),
    subscriber_ids: Joi.alternatives().try(
      Joi.array().items(Joi.alternatives().try(Joi.number().integer(), Joi.string())),
      Joi.string().allow('', null),
      Joi.number().integer()
    ).optional()
  }),
  getAllBannersSchema: Joi.object({
    min: Joi.number().integer().min(0).optional(),
    max: Joi.number().integer().min(1).optional(),
    banner_type: Joi.number().integer().valid(1, 2).optional(),
    status: Joi.number().integer().valid(0, 1).optional(),
    from_date: Joi.string().allow('', null).optional(),
    to_date: Joi.string().allow('', null).optional(),
    search: Joi.string().allow('', null).optional()
  }),
  getBannerByIdSchema: Joi.object({
    id: Joi.number().integer().required().messages({
      'any.required': 'Banner ID is required'
    })
  }),
  deleteBannerSchema: Joi.object({
    id: Joi.number().integer().required().messages({
      'any.required': 'Banner ID is required'
    })
  }),
  changeBannerStatusSchema: Joi.object({
    id: Joi.number().integer().required().messages({
      'any.required': 'Banner ID is required'
    }),
    status: Joi.number().integer().valid(0, 1).required().messages({
      'any.required': 'Status is required'
    })
  }),
  // Split bid payment (sheet row 42, 66): a cash part and a cheque part of one prize/advance, saved together.
  // Bid Payment "Adjust against dues" (sheet row 129).
  prizeMemberDuesSchema: Joi.object({ auction_id: Joi.string().uuid().required() }),
  adjustPrizeDuesSchema: Joi.object({
    auction_id: Joi.string().uuid().required(),
    // Either one amount for the winning ticket's instalments (first release), or an amount per ticket.
    amount: Joi.number().positive().precision(2).optional(),
    items: Joi.array().min(1).max(200).items(Joi.object({
      enrollment_id: Joi.number().integer().required(),
      instalment_amount: Joi.number().min(0).max(9999999999999).precision(2).default(0),
      penalty_amount: Joi.number().min(0).max(9999999999999).precision(2).default(0)
    })).optional(),
    payment_date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
    narration: Joi.string().max(1000).allow(null, '').optional(),
    override_reason: Joi.string().allow(null, '').optional()
  }),
  storePrizeSplitSchema: Joi.object({
    id: Joi.number().optional(),
    split_group_id: Joi.string().uuid().allow(null, '').optional(),
    payment_type: Joi.number().valid(1, 2).optional(),
    enrollment_id: Joi.number().integer().required(),
    payment_date: Joi.string().isoDate().required(),
    narration: Joi.string().allow(null, '').optional(),
    override_reason: Joi.string().allow('', null).optional(),
    // First release: a cash part and a cheque part.
    cash: Joi.object({
      id: Joi.number().optional(),
      account_id: Joi.number().integer().required(),
      amount: Joi.number().positive().precision(2).required()
    }),
    cheque: Joi.object({
      id: Joi.number().optional(),
      account_id: Joi.number().integer().required(),
      amount: Joi.number().positive().precision(2).required(),
      cheque_number: Joi.string().trim().max(255).required(),
      cheque_date: Joi.string().isoDate().required()
    }),
    // Tester round 3: any number of accounts (Cash, Bank, UPI), each with its own amount. A Bank part also sends
    // payment_mode 3 (cheque: number + date) or 4 (bank transfer: reference); a UPI part sends a reference.
    parts: Joi.array().min(2).max(8).items(Joi.object({
      id: Joi.number().optional(),
      account_id: Joi.number().integer().required(),
      amount: Joi.number().positive().precision(2).required(),
      payment_mode: Joi.number().valid(1, 2, 3, 4).optional(),
      cheque_number: Joi.string().trim().max(255).allow(null, '').optional(),
      cheque_date: Joi.string().isoDate().allow(null, '').optional(),
      reference_no: Joi.string().trim().max(255).allow(null, '').optional(),
      cash_notes: cashNotes
    }))
  }).or('parts', 'cash'),
  storeOrUpdatePrizePaymentSchema: Joi.object({
    id: Joi.number().optional(),
    auction_id: Joi.string().uuid().allow(null).optional(),
    enrollment_id: Joi.number().required(),
    payment_type: Joi.number().valid(1, 2, 3).required(),
    payment_date: Joi.string().isoDate().required(),
    account_id: Joi.number().allow(null).optional(),
    payment_mode: Joi.number().valid(1, 2, 3, 4).allow(null).optional(),
    amount: Joi.number().positive().precision(2).required(),
    cheque_number: Joi.string().allow(null, '').optional(),
    cheque_date: Joi.string().isoDate().allow(null, '').optional(),
    reference_no: Joi.string().allow(null, '').optional(),
    cash_notes: cashNotes,
    narration: Joi.string().allow(null, '').optional(),
    override_reason: Joi.string().allow('', null).optional()
  })
};
