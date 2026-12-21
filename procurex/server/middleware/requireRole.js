const { hasAnyRole } = require('../constants');

module.exports = function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !hasAnyRole(req.user, roles)) {
      return res.status(403).json({ message: 'You do not have permission for this action' });
    }
    next();
  };
};
