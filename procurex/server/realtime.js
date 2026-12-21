const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { User, Company } = require('./models');
const { getEffectiveRoles } = require('./constants');

let io = null;

function init(httpServer, origins) {
  io = new Server(httpServer, {
    cors: { origin: origins, credentials: true },
  });

  // Strict JWT authentication handshake (fixes P0 cross-tenant leak)
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');
      if (!token) return next(new Error('Authentication required'));

      const payload = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(payload.id).select('active role additionalRoles isPlatformAdmin isOrganizationOwner company tokenVersion deletedAt');
      if (!user || !user.active || user.deletedAt) return next(new Error('Account inactive'));
      if ((payload.tv || 0) !== (user.tokenVersion || 0)) return next(new Error('Session revoked'));

      const roles = getEffectiveRoles(user);
      if (roles.includes('super_admin')) {
        socket.user = { id: String(user._id), roles, companyId: null };
        return next();
      }

      if (!user.company) return next(new Error('No company assigned'));
      const company = await Company.findById(user.company).select('isActive subscriptionStatus licenseExpiry');
      if (!company || !company.isActive || !['trial', 'active'].includes(company.subscriptionStatus)) {
        return next(new Error('Subscription inactive'));
      }
      if (company.licenseExpiry && company.licenseExpiry.getTime() < Date.now()) {
        return next(new Error('Subscription expired'));
      }

      socket.user = { id: String(user._id), roles, companyId: String(user.company) };
      next();
    } catch {
      next(new Error('Invalid session'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.user.id}`);
    if (socket.user.companyId) {
      socket.join(`company:${socket.user.companyId}`);
    }
    if (socket.user.roles.includes('super_admin')) {
      socket.join('platform:admins');
    }
  });

  return io;
}

function emitToCompany(companyId, event, payload) {
  if (io && companyId) {
    io.to(`company:${String(companyId)}`).emit(event, payload);
  }
}

function emitToUser(userId, event, payload) {
  if (io && userId) {
    io.to(`user:${String(userId)}`).emit(event, payload);
  }
}

function emitToAdmins(event, payload) {
  if (io) {
    io.to('platform:admins').emit(event, payload);
  }
}

// Legacy alias kept safe: never broadcasts globally!
function emit() {}

module.exports = { init, emit, emitToCompany, emitToUser, emitToAdmins };
