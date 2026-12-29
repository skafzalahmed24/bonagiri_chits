const Joi = require('joi');

const getHomeRecordSchema = Joi.object({
  subscriber_id: Joi.alternatives().try(Joi.string(), Joi.number()).optional()
});

const getAllHomeRecordsSchema = Joi.object({
  subscriber_id: Joi.alternatives().try(Joi.string(), Joi.number()).optional(),
  type: Joi.number().valid(0, 1, 2).optional().default(0),
  auction_type: Joi.number().valid(1, 2).optional(),
  min: Joi.number().min(0).optional().default(0),
  max: Joi.number().min(1).optional().default(10)
});

const getUpcomingChitsSchema = Joi.object({
  min: Joi.number().integer().min(0).optional().default(0),
  max: Joi.number().integer().min(1).optional().default(10)
});

const submitChitInterestSchema = Joi.object({
  upcoming_chit_id: Joi.string().uuid().required().messages({
    'any.required': 'Upcoming Chit ID is required',
    'string.uuid': 'Invalid Upcoming Chit ID format'
  }),
  showing_interest: Joi.number().integer().valid(0, 1).required().messages({
    'any.required': 'Showing Interest is required (1 = Interested, 0 = Not Interested)',
    'any.only': 'Invalid showing_interest value. Must be 0 or 1.'
  })
});

const getPendingPaymentsSchema = Joi.object({
  subscriber_id: Joi.number().integer().optional(),
  min: Joi.number().integer().min(0).optional().default(0),
  max: Joi.number().integer().min(1).optional().default(10)
});

const getBidsSchema = Joi.object({
  type: Joi.number().integer().valid(1, 2, 3).required().messages({
    'any.required': 'Type is required',
    'any.only': 'Invalid type. Must be 1 (ongoing), 2 (upcoming), or 3 (history).'
  }),
  min: Joi.number().integer().min(0).optional().default(0),
  max: Joi.number().integer().min(1).optional().default(10)
});

const getBidDetailsSchema = Joi.object({
  group_id: Joi.string().uuid().required().messages({
    'any.required': 'Group ID is required',
    'string.uuid': 'Invalid Group ID format'
  }),
  subscriber_id: Joi.alternatives().try(Joi.number().integer(), Joi.string()).optional()
});

const getChitDetailsSchema = Joi.object({
  group_id: Joi.string().uuid().required().messages({
    'any.required': 'Group ID is required',
    'string.uuid': 'Invalid Group ID format'
  }),
  auction_type: Joi.number().valid(1, 2).optional()
});

const getPaymentHistorySchema = Joi.object({
  group_id: Joi.string().uuid().optional().allow(null, ''),
  min: Joi.number().integer().min(0).optional().default(0),
  max: Joi.number().integer().min(1).optional().default(20)
});

const getPaymentReceiptSchema = Joi.object({
  payment_id: Joi.string().required().messages({
    'any.required': 'Payment ID is required'
  })
});

const getBusinessListUnderMembersSchema = Joi.object({
  business_agent_id: Joi.number().integer().optional(),
  member_id: Joi.number().integer().optional(),
  min: Joi.number().integer().min(0).optional(),
  max: Joi.number().integer().min(1).optional(),
  search: Joi.string().allow('', null).optional()
});

const getBusinessAgentCommissionSummarySchema = Joi.object({
  business_agent_id: Joi.number().integer().optional(),
  min: Joi.number().integer().min(0).optional(),
  max: Joi.number().integer().min(1).optional()
});

const getHistoryByGroupIdSchema = Joi.object({
  group_id: Joi.string().uuid().required(),
  business_agent_id: Joi.number().integer().optional(),
  min: Joi.number().integer().min(0).optional(),
  max: Joi.number().integer().min(1).optional()
});

const getBusinessAgentChitDetailSchema = Joi.object({
  configure_business_agent_id: Joi.string().uuid().optional(),
  group_id: Joi.string().uuid().optional(),
  member_id: Joi.number().integer().optional(),
  business_agent_id: Joi.number().integer().optional()
});

const getBusinessAgentTotalCommissionSchema = Joi.object({
  business_agent_id: Joi.number().integer().optional(),
  min: Joi.number().integer().min(0).optional().default(0),
  max: Joi.number().integer().min(1).optional().default(10),
  search: Joi.string().allow('', null).optional()
});

const getBusinessAgentPaidCommissionSchema = Joi.object({
  business_agent_id: Joi.number().integer().optional(),
  min: Joi.number().integer().min(0).optional().default(0),
  max: Joi.number().integer().min(1).optional().default(10),
  search: Joi.string().allow('', null).optional(),
  from_date: Joi.date().iso().allow('', null).optional(),
  to_date: Joi.date().iso().allow('', null).optional()
});

const getBusinessAgentPendingCommissionSchema = Joi.object({
  business_agent_id: Joi.number().integer().optional(),
  min: Joi.number().integer().min(0).optional().default(0),
  max: Joi.number().integer().min(1).optional().default(10),
  search: Joi.string().allow('', null).optional(),
  from_date: Joi.date().iso().allow('', null).optional(),
  to_date: Joi.date().iso().allow('', null).optional()
});

const getBusinessAgentMemberJoinedSchema = Joi.object({
  business_agent_id: Joi.number().integer().optional(),
  min: Joi.number().integer().min(0).optional().default(0),
  max: Joi.number().integer().min(1).optional().default(10),
  search: Joi.string().allow('', null).optional()
});

const getCollectionAgentDashboardSchema = Joi.object({
  collection_agent_id: Joi.number().integer().optional(),
  from_date: Joi.date().iso().optional(),
  to_date: Joi.date().iso().optional()
});

const getCollectionAgentGroupDashboardSchema = Joi.object({
  group_id: Joi.string().uuid().required(),
  collection_agent_id: Joi.number().integer().optional(),
  min: Joi.number().integer().min(0).optional(),
  max: Joi.number().integer().min(1).optional()
});

const getPendingMembersSchema = Joi.object({
  collection_agent_id: Joi.number().integer().optional(),
  min: Joi.number().integer().min(0).optional(),
  max: Joi.number().integer().min(1).optional()
});

const getCollectionAgentActiveGroupsSchema = Joi.object({
  collection_agent_id: Joi.number().integer().optional(),
  min: Joi.number().integer().min(0).optional(),
  max: Joi.number().integer().min(1).optional()
});

const getTotalPendingCollectionSchema = Joi.object({
  collection_agent_id: Joi.number().integer().optional(),
  min: Joi.number().integer().min(0).optional().default(0),
  max: Joi.number().integer().min(1).optional().default(10),
  from_date: Joi.date().iso().allow('', null).optional(),
  to_date: Joi.date().iso().allow('', null).optional()
});

const getTodayCollectionSchema = Joi.object({
  collection_agent_id: Joi.number().integer().optional(),
  min: Joi.number().integer().min(0).optional().default(0),
  max: Joi.number().integer().min(1).optional().default(10),
  from_date: Joi.date().iso().allow('', null).optional(),
  to_date: Joi.date().iso().allow('', null).optional()
});

const getGroupsByCollectionAgentIdSchema = Joi.object({
  collection_agent_id: Joi.number().integer().optional()
});

const getMemberLedgerSchema = Joi.object({
  member_id: Joi.number().integer().required(),
  from_date: Joi.date().iso().optional(),
  to_date: Joi.date().iso().optional()
});

const getMembersByGroupIdSchema = Joi.object({
  group_id: Joi.string().uuid().required(),
  search: Joi.string().allow('', null).optional(),
  min: Joi.number().integer().min(0).optional().default(0),
  max: Joi.number().integer().min(1).optional().default(10)
});

const getMembersByCollectionAgentIdSchema = Joi.object({
  collection_agent_id: Joi.number().integer().required(),
  search: Joi.string().allow('', null).optional(),
  min: Joi.number().integer().min(0).optional().default(0),
  max: Joi.number().integer().min(1).optional().default(10)
});

const getCustomerDetailsByIdSchema = Joi.object({
  member_id: Joi.number().integer().required()
});

const getVisitHistorySchema = Joi.object({
  member_id: Joi.number().integer().required(),
  min: Joi.number().integer().min(0).optional().default(0),
  max: Joi.number().integer().min(1).optional().default(10)
});

const getVisitDetailsByIdSchema = Joi.object({
  visit_id: Joi.number().integer().required()
});

const storeCustomerVisitSchema = Joi.object({
  member_id: Joi.number().integer().required(),
  collection_agent_id: Joi.number().integer().required(),
  visitor_type: Joi.number().integer().valid(1, 2).required(),
  upload_proof: Joi.string().allow('', null).optional(),
  remarks: Joi.string().allow('', null).optional(),
  customer_vistor_status: Joi.number().integer().valid(0, 1, 3).optional().default(0)
});

const getMemberDuesSchema = Joi.object({
  member_id: Joi.number().integer().required(),
  group_id: Joi.alternatives().try(Joi.string(), Joi.number()).optional()
});

const getSubmissionsSchema = Joi.object({
  collection_agent_id: Joi.number().integer().optional(),
  type: Joi.number().integer().valid(1, 2, 3, 4).required(),
  min: Joi.number().integer().min(0).optional(),
  max: Joi.number().integer().min(1).optional()
});

const submitCollectionPaymentSchema = Joi.object({
  collection_agent_id: Joi.number().integer().optional(),
  member_id: Joi.number().integer().required(),
  // Optional: pay only this chit (web). The apps do not send it and keep paying the oldest dues of all chits.
  group_id: Joi.string().uuid().allow('', null).optional(),
  payment_type: Joi.number().integer().valid(1, 2, 3, 4, 5).required(),
  amount: Joi.number().precision(2).positive().required(),
  cash: Joi.object().optional(),
  transaction_id: Joi.string().optional(),
  cheque_number: Joi.string().optional(),
  bank_details: Joi.object().optional(),
  other_details: Joi.string().optional()
});

const getMemberDocumentsSchema = Joi.object({
  group_id: Joi.string().uuid().required(),
  member_id: Joi.number().integer().required()
});

const getDocumentSubmissionsSchema = Joi.object({
  collection_agent_id: Joi.number().integer().required(),
  min: Joi.number().integer().min(0).default(0),
  max: Joi.number().integer().min(1).default(50)
});

const DOCUMENT_TYPE_KEYS = ['aadhar', 'pan_card', 'bank_statement', 'photos', 'bond_paper_100', 'pay_slips', 'id_cards', 'property_documents', 'cheques'];
const docTick = Joi.object({
  document_type: Joi.string().valid(...DOCUMENT_TYPE_KEYS).required(),
  status: Joi.number().integer().valid(0, 1, 2, 3).required(),
});

const uploadMemberDocumentSchema = Joi.object({
  group_id: Joi.string().uuid().required(),
  member_id: Joi.number().integer().required(),

  // ---- Single-document upload (unchanged): one member document per call.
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
  ).when('documents', {
    is: Joi.exist(),
    then: Joi.optional(),
    otherwise: Joi.when('sureties', { is: Joi.exist(), then: Joi.optional(), otherwise: Joi.required() }),
  }),
  document_url: Joi.string().allow('', null).optional(),
  status: Joi.number().integer().valid(0, 1, 2).optional(),

  // ---- The Documents screen's single Save: send these instead of document_type.
  // Member ticks (status 1 submitted, 0 not submitted).
  documents: Joi.array().items(docTick).max(20).optional(),
  // The member's sureties: new (no id), edited (id), or removed (id + remove: true); at most 2 per ticket.
  sureties: Joi.array().max(10).items(Joi.object({
    id: Joi.number().integer().optional(),
    enrollment_id: Joi.number().integer().optional(),
    remove: Joi.boolean().optional(),
    name: Joi.string().trim().max(100).allow('', null).optional(),
    mobile_number: Joi.string().trim().max(20).allow('', null).optional(),
    alternate_mobile_number: Joi.string().trim().max(20).allow('', null).optional(),
    relation: Joi.string().trim().max(50).allow('', null).optional(),
    address: Joi.string().trim().max(500).allow('', null).optional(),
    documents: Joi.array().items(docTick).max(20).optional(),
  })).optional(),
});

const getAllGallerySchema = Joi.object({
  company_id: Joi.string().uuid().optional(),
  min: Joi.number().integer().min(0).optional(),
  max: Joi.number().integer().min(1).optional()
});

const registerTokenSchema = Joi.object({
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
});

const getNotificationHistorySchema = Joi.object({
  min: Joi.number().integer().min(0).optional().default(0),
  max: Joi.number().integer().min(1).optional().default(20),
  filter: Joi.string().valid('all', 'unread', 'read').optional().default('all')
}).unknown(true);

const markNotificationReadSchema = Joi.object({
  notification_id: Joi.string().uuid().required()
});

const deleteNotificationSchema = Joi.object({
  notification_id: Joi.string().uuid().optional().allow('', null),
  delete_all: Joi.boolean().optional().default(false)
});

const referMemberSchema = Joi.object({
  name: Joi.string().required(),
  mobile_number: Joi.string().required()
});

const getMyReferralsSchema = Joi.object({
  min: Joi.number().integer().min(0).optional(),
  max: Joi.number().integer().min(1).optional(),
  search: Joi.string().allow('', null).optional()
});

const getChitTypesSchema = Joi.object({
  min: Joi.number().integer().min(0).optional(),
  max: Joi.number().integer().min(1).optional()
});

const getUserValidOffersSchema = Joi.object({
  subscriber_id: Joi.alternatives().try(Joi.number().integer(), Joi.string()).optional(),
  member_id: Joi.alternatives().try(Joi.number().integer(), Joi.string()).optional(),
  banner_type: Joi.alternatives().try(Joi.number().integer(), Joi.string()).optional(),
  min: Joi.number().integer().min(0).optional(),
  max: Joi.number().integer().min(1).optional()
});

module.exports = {
  getUserValidOffersSchema,
  getChitTypesSchema,
  getHomeRecordSchema,
  getAllHomeRecordsSchema,
  getUpcomingChitsSchema,
  submitChitInterestSchema,
  getPendingPaymentsSchema,
  getBidsSchema,
  getBidDetailsSchema,
  getChitDetailsSchema,
  getPaymentHistorySchema,
  getPaymentReceiptSchema,
  getBusinessListUnderMembersSchema,
  getCollectionAgentDashboardSchema,
  getCollectionAgentGroupDashboardSchema,
  getCollectionAgentActiveGroupsSchema,
  getGroupsByCollectionAgentIdSchema,
  getMemberLedgerSchema,
  getMembersByGroupIdSchema,
  getMembersByCollectionAgentIdSchema,
  getCustomerDetailsByIdSchema,
  getVisitHistorySchema,
  getVisitDetailsByIdSchema,
  storeCustomerVisitSchema,
  getPendingMembersSchema,
  getMemberDuesSchema,
  getSubmissionsSchema,
  submitCollectionPaymentSchema,
  getMemberDocumentsSchema,
  getDocumentSubmissionsSchema,
  uploadMemberDocumentSchema,
  getAllGallerySchema,
  registerTokenSchema,
  getNotificationHistorySchema,
  markNotificationReadSchema,
  deleteNotificationSchema,
  referMemberSchema,
  getMyReferralsSchema,
  getTotalPendingCollectionSchema,
  getTodayCollectionSchema,
  getBusinessAgentTotalCommissionSchema,
  getBusinessAgentPaidCommissionSchema,
  getBusinessAgentPendingCommissionSchema,
  getBusinessAgentMemberJoinedSchema,
  getBusinessAgentCommissionSummarySchema,
  getHistoryByGroupIdSchema,
  getBusinessAgentChitDetailSchema
};
