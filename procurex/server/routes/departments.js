const express = require('express');
const { Department, User } = require('../models');
const auth = require('../middleware/auth');
const { requireTenant } = require('../middleware/auth');
const requireCompanyAdmin = require('../middleware/requireOwner');
const { validateObjectId, isValidId } = require('../middleware/validateObjectId');
const { logAudit } = require('../services/auditService');

const router = express.Router();

router.get('/', auth, requireTenant, async (req, res) => {
  const filter = { company: req.user.companyId };
  if (req.query.activeOnly === 'true') filter.active = true;
  const list = await Department.find(filter).populate('head', 'name email').sort({ name: 1 });
  res.json(list);
});

router.post('/', auth, requireCompanyAdmin, async (req, res) => {
  const name = String(req.body.name || '').trim();
  const code = String(req.body.code || '').trim().toUpperCase();
  const description = String(req.body.description || '').trim();
  const budget = Number(req.body.budget || 0);
  const head = req.body.head || null;

  if (!name) return res.status(400).json({ message: 'Department name is required' });
  if (!Number.isFinite(budget) || budget < 0) return res.status(400).json({ message: 'Budget must be a non-negative number' });
  if (await Department.exists({ company: req.user.companyId, name })) {
    return res.status(409).json({ message: 'Department with this name already exists' });
  }

  let validHead = null;
  if (head) {
    if (!isValidId(head)) return res.status(400).json({ message: 'Invalid department head ID' });
    const headUser = await User.findOne({ _id: head, company: req.user.companyId, deletedAt: null });
    if (!headUser) return res.status(400).json({ message: 'Department head not found in your company' });
    validHead = headUser._id;
  }

  const dept = await Department.create({
    company: req.user.companyId,
    name,
    code,
    description,
    budget,
    head: validHead,
  });

  await logAudit({
    req,
    action: 'department.created',
    entity: 'Department',
    entityId: dept._id,
    entityLabel: dept.name,
    summary: `Created department "${dept.name}"`,
  });

  res.status(201).json(await dept.populate('head', 'name email'));
});

router.patch('/:id', auth, requireCompanyAdmin, validateObjectId('id'), async (req, res) => {
  const dept = await Department.findOne({ _id: req.params.id, company: req.user.companyId });
  if (!dept) return res.status(404).json({ message: 'Department not found' });

  if (req.body.name !== undefined) {
    const name = String(req.body.name).trim();
    if (!name) return res.status(400).json({ message: 'Department name cannot be empty' });
    const dup = await Department.exists({ company: req.user.companyId, name, _id: { $ne: dept._id } });
    if (dup) return res.status(409).json({ message: 'Another department already uses this name' });
    dept.name = name;
  }
  if (req.body.code !== undefined) dept.code = String(req.body.code).trim().toUpperCase();
  if (req.body.description !== undefined) dept.description = String(req.body.description).trim();
  if (req.body.budget !== undefined) {
    const b = Number(req.body.budget);
    if (!Number.isFinite(b) || b < 0) return res.status(400).json({ message: 'Budget must be a non-negative number' });
    dept.budget = b;
  }
  if (req.body.head !== undefined) {
    if (!req.body.head) {
      dept.head = null;
    } else if (isValidId(req.body.head)) {
      const headUser = await User.findOne({ _id: req.body.head, company: req.user.companyId, deletedAt: null });
      if (!headUser) return res.status(400).json({ message: 'Department head not found in your company' });
      dept.head = headUser._id;
    } else {
      return res.status(400).json({ message: 'Invalid department head ID' });
    }
  }
  if (req.body.active !== undefined) dept.active = Boolean(req.body.active);

  await dept.save();
  await logAudit({
    req,
    action: 'department.updated',
    entity: 'Department',
    entityId: dept._id,
    entityLabel: dept.name,
    summary: `Updated department "${dept.name}"`,
  });
  res.json(await dept.populate('head', 'name email'));
});

module.exports = router;
