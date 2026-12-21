const express = require('express');
const { AuditLog } = require('../models');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { hasAnyRole } = require('../constants');

const router = express.Router();

// Personal / workspace activity feed backed by real MongoDB AuditLog
router.get('/activity', auth, async (req, res) => {
  const isSuper = hasAnyRole(req.user, ['super_admin']);
  const canSeeCompany = hasAnyRole(req.user, ['company_admin', 'finance_manager', 'approver']);
  const filter = isSuper
    ? {}
    : canSeeCompany
      ? { company: req.user.companyId }
      : { company: req.user.companyId, actor: req.user.id };

  const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(80);
  res.json(logs);
});

// Governance audit log with filtering (Super Admin sees global; Company Admin/Approver/Finance see tenant only)
router.get('/', auth, requireRole('super_admin', 'company_admin', 'approver', 'finance_manager'), async (req, res) => {
  const isSuper = hasAnyRole(req.user, ['super_admin']);
  const filter = isSuper ? {} : { company: req.user.companyId };

  if (req.query.entity) filter.entity = String(req.query.entity).trim();
  if (req.query.action) {
    filter.action = new RegExp(String(req.query.action).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }
  if (req.query.search) {
    const rx = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ summary: rx }, { actorName: rx }, { entityLabel: rx }, { action: rx }];
  }

  const limit = Math.min(200, Math.max(10, Number(req.query.limit || 100)));
  const logs = await AuditLog.find(filter)
    .populate('company', 'name slug')
    .sort({ createdAt: -1 })
    .limit(limit);

  res.json(logs);
});

module.exports = router;
