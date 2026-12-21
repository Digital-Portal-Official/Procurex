const express = require('express');
const { ApprovalPolicy } = require('../models');
const auth = require('../middleware/auth');
const { requireTenant } = require('../middleware/auth');
const requireCompanyAdmin = require('../middleware/requireOwner');
const { validateObjectId } = require('../middleware/validateObjectId');
const { ensureDefaultPolicies, getCompanyPolicies } = require('../services/approvalService');
const { logAudit } = require('../services/auditService');

const router = express.Router();
const ALLOWED_APPROVER_ROLES = ['approver', 'finance_manager', 'company_admin'];

router.get('/', auth, requireTenant, async (req, res) => {
  const policies = await getCompanyPolicies(req.user.companyId);
  res.json(policies);
});

router.post('/', auth, requireCompanyAdmin, async (req, res) => {
  await ensureDefaultPolicies(req.user.companyId);
  const name = String(req.body.name || '').trim();
  const minAmount = Number(req.body.minAmount);
  const maxAmount = req.body.maxAmount === '' || req.body.maxAmount === null || req.body.maxAmount === undefined
    ? null
    : Number(req.body.maxAmount);
  const levels = Array.isArray(req.body.levels) ? req.body.levels : [];

  if (!name) return res.status(400).json({ message: 'Policy name is required' });
  if (!Number.isFinite(minAmount) || minAmount < 0) {
    return res.status(400).json({ message: 'Minimum amount must be 0 or greater' });
  }
  if (maxAmount !== null && (!Number.isFinite(maxAmount) || maxAmount < minAmount)) {
    return res.status(400).json({ message: 'Maximum amount must be greater than or equal to minimum amount' });
  }
  if (levels.length === 0) {
    return res.status(400).json({ message: 'At least one approval level is required' });
  }

  const cleanLevels = [];
  for (let i = 0; i < levels.length; i += 1) {
    const l = levels[i];
    if (!ALLOWED_APPROVER_ROLES.includes(l.role)) {
      return res.status(400).json({ message: `Invalid approver role at level ${i + 1}` });
    }
    cleanLevels.push({
      level: i + 1,
      label: String(l.label || `Level ${i + 1} Approval`).trim(),
      role: l.role,
    });
  }

  const policy = await ApprovalPolicy.create({
    company: req.user.companyId,
    name,
    minAmount,
    maxAmount,
    levels: cleanLevels,
    active: true,
    isDefault: false,
  });

  await logAudit({
    req,
    action: 'approval_policy.created',
    entity: 'ApprovalPolicy',
    entityId: policy._id,
    entityLabel: policy.name,
    summary: `Created approval policy "${policy.name}" (${cleanLevels.length} level(s))`,
  });

  res.status(201).json(policy);
});

router.patch('/:id', auth, requireCompanyAdmin, validateObjectId('id'), async (req, res) => {
  const policy = await ApprovalPolicy.findOne({ _id: req.params.id, company: req.user.companyId });
  if (!policy) return res.status(404).json({ message: 'Approval policy not found' });

  if (req.body.name !== undefined) policy.name = String(req.body.name).trim();
  if (req.body.minAmount !== undefined) {
    const min = Number(req.body.minAmount);
    if (!Number.isFinite(min) || min < 0) return res.status(400).json({ message: 'Invalid minimum amount' });
    policy.minAmount = min;
  }
  if (req.body.maxAmount !== undefined) {
    policy.maxAmount = req.body.maxAmount === '' || req.body.maxAmount === null ? null : Number(req.body.maxAmount);
  }
  if (Array.isArray(req.body.levels) && req.body.levels.length > 0) {
    const clean = [];
    for (let i = 0; i < req.body.levels.length; i += 1) {
      const l = req.body.levels[i];
      if (!ALLOWED_APPROVER_ROLES.includes(l.role)) {
        return res.status(400).json({ message: `Invalid approver role at level ${i + 1}` });
      }
      clean.push({ level: i + 1, label: String(l.label || `Level ${i + 1} Approval`).trim(), role: l.role });
    }
    policy.levels = clean;
  }
  if (req.body.active !== undefined) policy.active = Boolean(req.body.active);

  await policy.save();
  await logAudit({
    req,
    action: 'approval_policy.updated',
    entity: 'ApprovalPolicy',
    entityId: policy._id,
    entityLabel: policy.name,
    summary: `Updated approval policy "${policy.name}"`,
  });

  res.json(policy);
});

router.delete('/:id', auth, requireCompanyAdmin, validateObjectId('id'), async (req, res) => {
  const policy = await ApprovalPolicy.findOneAndDelete({ _id: req.params.id, company: req.user.companyId });
  if (!policy) return res.status(404).json({ message: 'Approval policy not found' });
  await logAudit({
    req,
    action: 'approval_policy.deleted',
    entity: 'ApprovalPolicy',
    entityId: policy._id,
    entityLabel: policy.name,
    summary: `Deleted approval policy "${policy.name}"`,
  });
  res.json({ message: 'Policy deleted' });
});

module.exports = router;
