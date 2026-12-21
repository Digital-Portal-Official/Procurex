const { hasAnyRole } = require('../constants');

module.exports = function requireCompanyAdmin(req, res, next) {
  if (!req.user || !req.user.companyId || !hasAnyRole(req.user, ['company_admin'])) {
    return res.status(403).json({ message: 'Only the Company Admin can perform this action' });
  }
  next();
};
