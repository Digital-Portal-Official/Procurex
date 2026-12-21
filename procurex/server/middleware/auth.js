const jwt = require('jsonwebtoken');
const { User, Company } = require('../models');
const { getEffectiveRoles, normalizeRole } = require('../constants');

function getSubscriptionState(company) {
  if (!company) {
    return { accessible: false, status: 'missing', reason: 'Company workspace not found.' };
  }
  if (!company.isActive || company.subscriptionStatus === 'suspended') {
    return {
      accessible: false,
      status: 'suspended',
      reason: 'Your company workspace has been suspended. Please contact Ledger ProcureX support.',
    };
  }
  if (company.subscriptionStatus === 'cancelled') {
    return {
      accessible: false,
      status: 'cancelled',
      reason: 'Your company subscription has been cancelled. Please contact Ledger ProcureX support.',
    };
  }
  if (company.subscriptionStatus === 'expired') {
    return {
      accessible: false,
      status: 'expired',
      reason: 'Your company subscription has expired. Please renew your plan to continue.',
    };
  }
  if (company.licenseExpiry && company.licenseExpiry.getTime() < Date.now()) {
    return {
      accessible: false,
      status: 'expired',
      reason: 'Your company subscription has expired. Please renew your plan to continue.',
    };
  }
  return { accessible: true, status: company.subscriptionStatus, reason: null };
}

function subscriptionIsAccessible(company) {
  return getSubscriptionState(company).accessible;
}

async function resolveAuth(req, res, { allowExpiredSubscription = false } = {}) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    res.status(401).json({ message: 'Authentication required' });
    return null;
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    res.status(401).json({ message: 'Session expired, please sign in again' });
    return null;
  }

  const user = await User.findById(payload.id).select(
    'name email role additionalRoles isPlatformAdmin isOrganizationOwner company department active deletedAt tokenVersion'
  );
  if (!user || !user.active || user.deletedAt) {
    res.status(401).json({ message: 'Account is inactive or has been disabled' });
    return null;
  }
  if ((payload.tv || 0) !== (user.tokenVersion || 0)) {
    res.status(401).json({ message: 'Session revoked, please sign in again' });
    return null;
  }

  const roles = getEffectiveRoles(user);
  const isSuperAdmin = roles.includes('super_admin');

  if (isSuperAdmin) {
    req.user = {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: 'super_admin',
      roles,
      isPlatformAdmin: true,
      isOrganizationOwner: false,
      companyId: null,
      departmentId: null,
    };
    req.company = null;
    return req.user;
  }

  if (!user.company) {
    res.status(403).json({ message: 'Account is not assigned to a company workspace' });
    return null;
  }

  const company = await Company.findById(user.company);
  const sub = getSubscriptionState(company);
  if (!sub.accessible && !allowExpiredSubscription) {
    res.status(402).json({
      code: 'SUBSCRIPTION_BLOCKED',
      subscriptionStatus: sub.status,
      licenseExpiry: company?.licenseExpiry || null,
      companyName: company?.name || '',
      message: sub.reason,
    });
    return null;
  }

  req.company = company;
  req.user = {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: normalizeRole(user.role),
    roles,
    isPlatformAdmin: false,
    isOrganizationOwner: Boolean(user.isOrganizationOwner),
    companyId: String(user.company),
    departmentId: user.department ? String(user.department) : null,
  };
  return req.user;
}

async function auth(req, res, next) {
  const user = await resolveAuth(req, res, { allowExpiredSubscription: false });
  if (user) next();
}

// Allows reading /auth/me even when subscription is expired so the UI can show the blocked screen properly
async function authAllowExpired(req, res, next) {
  const user = await resolveAuth(req, res, { allowExpiredSubscription: true });
  if (user) next();
}

// Rejects Super Admin from accidentally hitting tenant-scoped routes without a tenant
function requireTenant(req, res, next) {
  if (!req.user || !req.user.companyId) {
    return res.status(403).json({ message: 'Company workspace context required' });
  }
  next();
}

module.exports = auth;
module.exports.auth = auth;
module.exports.authAllowExpired = authAllowExpired;
module.exports.requireTenant = requireTenant;
module.exports.subscriptionIsAccessible = subscriptionIsAccessible;
module.exports.getSubscriptionState = getSubscriptionState;
