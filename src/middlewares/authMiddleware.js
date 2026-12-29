const { errorResponse } = require('../utils/responseHelper');
const statusCodes = require('../utils/statusCodes');
const { verifyAccessToken } = require('../utils/jwtHelper');
const { isCollectionAgent, staffCanView, staffHasAnyView } = require('../utils/authHelpers');

if (!process.env.DEFAULT_API_TOKEN) {
  console.error("FATAL ERROR: DEFAULT_API_TOKEN is not defined in the environment.");
  process.exit(1);
}

const DEFAULT_API_TOKEN = process.env.DEFAULT_API_TOKEN;

const authenticateDefaultToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  
  let token = authHeader;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  }

  if (!token || token !== DEFAULT_API_TOKEN) {
    return errorResponse(res, statusCodes.NOT_FOUND, 'Invalid or missing default token');
  }

  next();
};

const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  
  let token = authHeader;
  // The token generally comes in format: "Bearer <token>"
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  }

  if (!token) {
    return errorResponse(res, statusCodes.NOT_FOUND, 'Access token is missing or invalid');
  }

  try {
    const { RevokedToken, Company, StaffUser, Member } = require('../models');
    const isRevoked = await RevokedToken.findOne({ where: { token } });
    if (isRevoked) {
      return errorResponse(res, statusCodes.UNAUTHORIZED, 'Token has been revoked or logged out');
    }

    const decoded = verifyAccessToken(token);
    // Attach the decoded token payload to the request object so downstream controllers can use it
    req.user = decoded;
    next();
  } catch (error) {
    return errorResponse(res, statusCodes.UNAUTHORIZED, 'Invalid or expired access token');
  }
};

const authenticateSuperAdminToken = (req, res, next) => {
  authenticateToken(req, res, (err) => {
    if (err) return next(err);
    if (!req.user || req.user.role !== 'superadmin') {
      return errorResponse(res, statusCodes.FORBIDDEN, 'Access restricted to Super Admin');
    }
    next();
  });
};

const requirePermission = (moduleId) => (req, res, next) => {
  if (!req.user) return errorResponse(res, statusCodes.FORBIDDEN, 'Insufficient permissions');
  if (req.user.role === 'company') return next();
  if (req.user.role === 'staff' && staffCanView(req.user.permissions, moduleId)) return next();
  return errorResponse(res, statusCodes.FORBIDDEN, `You don't have permission to access this module`);
};

// Passes when a staff user holds view access to at least one of the modules.
// moduleIds may be an array, or a function of req returning one (for endpoints
// shared by several modules, e.g. vouchers routed by voucher_type).
const requireAnyPermission = (moduleIds) => (req, res, next) => {
  if (!req.user) return errorResponse(res, statusCodes.FORBIDDEN, 'Insufficient permissions');
  if (req.user.role === 'company') return next();
  const ids = typeof moduleIds === 'function' ? moduleIds(req) : moduleIds;
  if (req.user.role === 'staff' && ids.some((id) => staffCanView(req.user.permissions, id))) return next();
  return errorResponse(res, statusCodes.FORBIDDEN, `You don't have permission to access this module`);
};

const requirePermissionOrUserRole = (moduleId, extraRole) => (req, res, next) => {
  if (!req.user) return errorResponse(res, statusCodes.FORBIDDEN, 'Insufficient permissions');
  if (req.user.role === extraRole) return next();
  if (req.user.role === 'company') return next();
  if (req.user.role === 'staff' && staffCanView(req.user.permissions, moduleId)) return next();
  return errorResponse(res, statusCodes.FORBIDDEN, `You don't have permission to access this module`);
};

const requireRole = (allowedRoles) => (req, res, next) => {
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  if (!req.user?.role || !roles.includes(req.user.role)) {
    return errorResponse(res, statusCodes.FORBIDDEN, `This action requires one of: ${roles.join(', ')}`);
  }
  next();
};

// Office users only: the company admin, or a staff user holding at least one
// permission. For lookups every office screen needs (group and member pickers);
// members and agents using the portal are refused.
const requireOfficeUser = (req, res, next) => {
  if (!req.user) return errorResponse(res, statusCodes.FORBIDDEN, 'Insufficient permissions');
  if (req.user.role === 'company') return next();
  if (req.user.role === 'staff' && staffHasAnyView(req.user.permissions)) return next();
  return errorResponse(res, statusCodes.FORBIDDEN, 'Insufficient permissions');
};

// After a module permission: staff may view and add, only the company admin edits (a body with an id) or deletes.
// The office lists hide Edit and Delete from staff the same way (lesson L50).
const requireAdminToChange = (req, res, next) => {
  if (req.user?.role === 'company') return next();
  if (!req.path.endsWith('/delete') && !req.body?.id) return next();
  return errorResponse(res, statusCodes.FORBIDDEN, 'Only the company admin can edit or delete this');
};

// Collection agents only: a member-portal / mobile token whose introduced_as holds the
// collection-agent type (id 18). Company, staff, superadmin and plain member tokens are refused.
// Which members/groups the agent may touch is checked in the service (their own tickets).
const requireCollectionAgent = (req, res, next) => {
  if (!req.user || req.user.role !== 'member' || !isCollectionAgent(req.user)) {
    return errorResponse(res, statusCodes.FORBIDDEN, 'This action is for collection agents only');
  }
  next();
};

module.exports = {
  requireCollectionAgent,
  requireOfficeUser,
  requireAdminToChange,
  authenticateDefaultToken,
  authenticateToken,
  authenticateSuperAdminToken,
  requirePermission,
  requireAnyPermission,
  requirePermissionOrUserRole,
  requireRole
};
