const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { User, Company, Department } = require('../models');
const auth = require('../middleware/auth');
const requireCompanyAdmin = require('../middleware/requireOwner');
const { validateObjectId, isValidId } = require('../middleware/validateObjectId');
const { COMPANY_ROLES, getEffectiveRoles } = require('../constants');
const { logAudit } = require('../services/auditService');

const router = express.Router();
const guard = [auth, requireCompanyAdmin];

function formatUser(u) {
  const roles = getEffectiveRoles(u);
  return {
    _id: u._id,
    name: u.name,
    email: u.email,
    role: roles[0],
    roles,
    additionalRoles: u.additionalRoles || [],
    department: u.department || null,
    jobTitle: u.jobTitle || '',
    phone: u.phone || '',
    active: u.active,
    isOrganizationOwner: Boolean(u.isOrganizationOwner),
    pendingSetup: Boolean(u.setupExpiresAt && new Date(u.setupExpiresAt) > new Date() && !u.active),
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
  };
}

// List all non-deleted employees in this company
router.get('/', ...guard, async (req, res) => {
  const filter = { company: req.user.companyId, deletedAt: null };
  if (req.query.search) {
    const rx = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { jobTitle: rx }];
  }
  if (req.query.role && COMPANY_ROLES.includes(req.query.role)) {
    filter.role = req.query.role;
  }
  const users = await User.find(filter)
    .select('+setupExpiresAt')
    .populate('department', 'name code')
    .sort({ createdAt: 1 });
  res.json(users.map(formatUser));
});

// Add or invite a new employee (enforces plan maxUsers seat limit)
router.post('/', ...guard, async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const invite = req.body.invite !== false;
  const role = req.body.role;
  const additionalRoles = Array.isArray(req.body.additionalRoles)
    ? req.body.additionalRoles.filter((r) => COMPANY_ROLES.includes(r) && r !== role)
    : [];
  const jobTitle = String(req.body.jobTitle || '').trim();
  const phone = String(req.body.phone || '').trim();
  const department = req.body.department || null;

  if (!name || !email || !email.includes('@')) {
    return res.status(400).json({ message: 'Valid full name and email are required' });
  }
  if (!COMPANY_ROLES.includes(role)) {
    return res.status(400).json({ message: 'Invalid role selected' });
  }
  if (!invite && password.length < 8) {
    return res.status(400).json({ message: 'Password must be at least 8 characters long' });
  }
  if (await User.exists({ company: req.user.companyId, email, deletedAt: null })) {
    return res.status(409).json({ message: 'This email is already registered in your company' });
  }

  // Enforce plan seat limit
  const [company, currentCount] = await Promise.all([
    Company.findById(req.user.companyId).select('maxUsers'),
    User.countDocuments({ company: req.user.companyId, deletedAt: null }),
  ]);
  if (company && currentCount >= (company.maxUsers || 10)) {
    return res.status(403).json({
      message: `User limit reached (${company.maxUsers} users on your current plan). Contact Ledger ProcureX to upgrade.`,
    });
  }

  let validDept = null;
  if (department) {
    if (!isValidId(department)) return res.status(400).json({ message: 'Invalid department ID' });
    const d = await Department.findOne({ _id: department, company: req.user.companyId });
    if (!d) return res.status(400).json({ message: 'Department not found' });
    validDept = d._id;
  }

  if (invite) {
    const setupToken = crypto.randomBytes(32).toString('hex');
    const setupExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const user = await User.create({
      name,
      email,
      role,
      additionalRoles,
      department: validDept,
      jobTitle,
      phone,
      company: req.user.companyId,
      active: false,
      invitedBy: req.user.id,
      passwordHash: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10),
      setupTokenHash: crypto.createHash('sha256').update(setupToken).digest('hex'),
      setupExpiresAt,
    });

    await logAudit({
      req,
      action: 'user.invited',
      entity: 'User',
      entityId: user._id,
      entityLabel: user.email,
      summary: `Invited ${user.name} (${role})`,
    });

    return res.status(201).json({
      ...formatUser(user),
      setupToken,
      setupExpiresAt,
    });
  }

  const user = await User.create({
    name,
    email,
    role,
    additionalRoles,
    department: validDept,
    jobTitle,
    phone,
    company: req.user.companyId,
    active: true,
    invitedBy: req.user.id,
    passwordHash: await bcrypt.hash(password, 10),
  });

  await logAudit({
    req,
    action: 'user.created',
    entity: 'User',
    entityId: user._id,
    entityLabel: user.email,
    summary: `Created employee ${user.name} (${role})`,
  });

  res.status(201).json(formatUser(await user.populate('department', 'name code')));
});

// Regenerate invite setup link for pending or reset user
router.post('/:id/resend-invite', ...guard, validateObjectId('id'), async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, company: req.user.companyId, deletedAt: null });
  if (!user) return res.status(404).json({ message: 'Employee not found' });

  const setupToken = crypto.randomBytes(32).toString('hex');
  const setupExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  user.setupTokenHash = crypto.createHash('sha256').update(setupToken).digest('hex');
  user.setupExpiresAt = setupExpiresAt;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  await logAudit({
    req,
    action: 'user.invite_regenerated',
    entity: 'User',
    entityId: user._id,
    entityLabel: user.email,
    summary: `Regenerated account setup link for ${user.name}`,
  });

  res.json({ setupToken, setupExpiresAt, message: 'New setup link generated' });
});

// Update employee details, roles, department or password
router.patch('/:id', ...guard, validateObjectId('id'), async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, company: req.user.companyId, deletedAt: null });
  if (!user) return res.status(404).json({ message: 'Employee not found' });

  const isSelf = String(user._id) === req.user.id;
  const { name, role, additionalRoles, password, department, jobTitle, phone } = req.body;

  if (name !== undefined) {
    if (!String(name).trim()) return res.status(400).json({ message: 'Name cannot be empty' });
    user.name = String(name).trim();
  }

  if (role !== undefined) {
    if (!COMPANY_ROLES.includes(role)) return res.status(400).json({ message: 'Invalid role' });
    if (isSelf && role !== 'company_admin') {
      return res.status(400).json({ message: 'You cannot remove your own Company Admin role' });
    }
    user.role = role;
  }

  if (Array.isArray(additionalRoles)) {
    user.additionalRoles = [...new Set(additionalRoles.filter((r) => COMPANY_ROLES.includes(r) && r !== user.role))];
  }

  if (jobTitle !== undefined) user.jobTitle = String(jobTitle).trim();
  if (phone !== undefined) user.phone = String(phone).trim();

  if (department !== undefined) {
    if (!department) {
      user.department = null;
    } else if (isValidId(department)) {
      const d = await Department.findOne({ _id: department, company: req.user.companyId });
      if (!d) return res.status(400).json({ message: 'Department not found' });
      user.department = d._id;
    } else {
      return res.status(400).json({ message: 'Invalid department ID' });
    }
  }

  if (password) {
    if (String(password).length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters long' });
    }
    user.passwordHash = await bcrypt.hash(String(password), 10);
    user.tokenVersion = (user.tokenVersion || 0) + 1;
  }

  await user.save();
  await logAudit({
    req,
    action: 'user.updated',
    entity: 'User',
    entityId: user._id,
    entityLabel: user.email,
    summary: `Updated employee ${user.name}`,
    changes: { role: user.role, additionalRoles: user.additionalRoles, passwordChanged: Boolean(password) },
  });

  res.json(formatUser(await user.populate('department', 'name code')));
});

// Activate or deactivate employee
router.patch('/:id/status', ...guard, validateObjectId('id'), async (req, res) => {
  const { active } = req.body;
  if (typeof active !== 'boolean') return res.status(400).json({ message: 'active must be true or false' });
  if (String(req.params.id) === req.user.id) {
    return res.status(400).json({ message: 'You cannot deactivate your own account' });
  }

  const user = await User.findOne({ _id: req.params.id, company: req.user.companyId, deletedAt: null });
  if (!user) return res.status(404).json({ message: 'Employee not found' });

  user.active = active;
  if (!active) user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  await logAudit({
    req,
    action: active ? 'user.activated' : 'user.deactivated',
    entity: 'User',
    entityId: user._id,
    entityLabel: user.email,
    summary: `${active ? 'Activated' : 'Deactivated'} employee ${user.name}`,
  });

  res.json(formatUser(await user.populate('department', 'name code')));
});

// Soft-delete preserves historical procurement & audit records
router.delete('/:id', ...guard, validateObjectId('id'), async (req, res) => {
  if (String(req.params.id) === req.user.id) {
    return res.status(400).json({ message: 'You cannot remove your own account' });
  }
  const user = await User.findOne({ _id: req.params.id, company: req.user.companyId, deletedAt: null });
  if (!user) return res.status(404).json({ message: 'Employee not found' });

  user.active = false;
  user.deletedAt = new Date();
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  await logAudit({
    req,
    action: 'user.removed',
    entity: 'User',
    entityId: user._id,
    entityLabel: user.email,
    summary: `Removed employee ${user.name} (historical records preserved)`,
  });

  res.json({ message: 'Employee removed (historical records preserved)' });
});

module.exports = router;
