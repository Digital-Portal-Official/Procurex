const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { rateLimit } = require('express-rate-limit');
const { Company, User, SubscriptionPlan, Subscription } = require('../models');
const { authAllowExpired, getSubscriptionState } = require('../middleware/auth');
const { getEffectiveRoles, INDUSTRY_PRESETS } = require('../constants');
const { ensureDefaultPolicies } = require('../services/approvalService');
const { logAudit } = require('../services/auditService');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Please try again later.' },
});

function makeSlug(value) {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function issueToken(user) {
  const roles = getEffectiveRoles(user);
  return jwt.sign(
    {
      id: user._id.toString(),
      role: roles.includes('super_admin') ? 'super_admin' : roles[0],
      roles,
      name: user.name,
      companyId: user.company ? String(user.company) : null,
      tv: user.tokenVersion || 0,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '12h' }
  );
}

function serializeUser(userDoc, companyDoc = null) {
  const roles = getEffectiveRoles(userDoc);
  const sub = companyDoc ? getSubscriptionState(companyDoc) : null;
  return {
    id: userDoc._id,
    _id: userDoc._id,
    name: userDoc.name,
    email: userDoc.email,
    role: roles.includes('super_admin') ? 'super_admin' : roles[0],
    roles,
    additionalRoles: userDoc.additionalRoles || [],
    isPlatformAdmin: Boolean(userDoc.isPlatformAdmin || roles.includes('super_admin')),
    isOrganizationOwner: Boolean(userDoc.isOrganizationOwner),
    department: userDoc.department || null,
    jobTitle: userDoc.jobTitle || '',
    phone: userDoc.phone || '',
    active: userDoc.active,
    companyId: userDoc.company ? String(userDoc.company) : null,
    company: companyDoc
      ? {
          id: companyDoc._id,
          name: companyDoc.name,
          slug: companyDoc.slug,
          industry: companyDoc.industry,
          currency: companyDoc.currency || 'PKR',
          planName: companyDoc.planName || 'Trial',
          planType: companyDoc.planType || 'monthly',
          maxUsers: companyDoc.maxUsers || 10,
          subscriptionStatus: sub?.status || companyDoc.subscriptionStatus,
          subscriptionAccessible: Boolean(sub?.accessible),
          subscriptionReason: sub?.reason || null,
          licenseStart: companyDoc.licenseStart,
          licenseExpiry: companyDoc.licenseExpiry,
          settings: companyDoc.settings || {},
          industryPresets: INDUSTRY_PRESETS,
        }
      : null,
  };
}

// One-time invite setup validation
router.get('/account-setup/:token', authLimiter, async (req, res) => {
  const raw = String(req.params.token || '');
  if (raw.length < 32) return res.status(410).json({ message: 'Setup link is invalid or has expired' });
  const tokenHash = crypto.createHash('sha256').update(raw).digest('hex');
  const user = await User.findOne({
    setupTokenHash: tokenHash,
    setupExpiresAt: { $gt: new Date() },
    deletedAt: null,
  })
    .select('+setupTokenHash +setupExpiresAt')
    .populate('company', 'name slug');

  if (!user) return res.status(410).json({ message: 'Setup link is invalid or has expired' });
  const roles = getEffectiveRoles(user);
  res.json({
    name: user.name,
    email: user.email,
    role: roles[0],
    roles,
    companyName: user.company?.name || 'Ledger ProcureX',
    companySlug: user.company?.slug || '',
  });
});

router.post('/account-setup/:token', authLimiter, async (req, res) => {
  const password = String(req.body.password || '');
  if (password.length < 8) {
    return res.status(400).json({ message: 'Password must be at least 8 characters long' });
  }

  const raw = String(req.params.token || '');
  if (raw.length < 32) return res.status(410).json({ message: 'Setup link is invalid or has expired' });
  const tokenHash = crypto.createHash('sha256').update(raw).digest('hex');
  const user = await User.findOne({
    setupTokenHash: tokenHash,
    setupExpiresAt: { $gt: new Date() },
    deletedAt: null,
  }).select('+setupTokenHash +setupExpiresAt');

  if (!user) return res.status(410).json({ message: 'Setup link is invalid or has expired' });

  user.passwordHash = await bcrypt.hash(password, 10);
  user.active = true;
  user.setupTokenHash = undefined;
  user.setupExpiresAt = undefined;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  await logAudit({
    req,
    company: user.company,
    actor: { id: user._id, name: user.name, role: getEffectiveRoles(user)[0] },
    action: 'user.activated',
    entity: 'User',
    entityId: user._id,
    entityLabel: user.email,
    summary: `${user.name} completed account setup and set password`,
  });

  res.json({ message: 'Password set successfully. You can now sign in.' });
});

router.get('/setup-status', async (req, res) => {
  const [companyCount, userCount, superAdminCount] = await Promise.all([
    Company.countDocuments(),
    User.countDocuments(),
    User.countDocuments({ isPlatformAdmin: true }),
  ]);
  res.json({
    needsSetup: companyCount === 0 && userCount === 0,
    needsSuperAdmin: superAdminCount === 0,
  });
});

// First-time platform Super Admin initialization (locked immediately once 1 exists)
router.post('/bootstrap-super-admin', authLimiter, async (req, res) => {
  const existingAdmin = await User.exists({ isPlatformAdmin: true });
  if (existingAdmin) {
    return res.status(409).json({ message: 'A Super Admin account already exists' });
  }

  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').toLowerCase().trim();
  const password = String(req.body.password || '');

  if (!name) return res.status(400).json({ message: 'Full name is required' });
  if (!email || !email.includes('@')) return res.status(400).json({ message: 'Valid email is required' });
  if (password.length < 8) return res.status(400).json({ message: 'Password must be at least 8 characters long' });

  const admin = await User.create({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 12),
    role: 'super_admin',
    isPlatformAdmin: true,
    company: null,
    active: true,
  });

  await logAudit({
    req,
    company: null,
    actor: { id: admin._id, name: admin.name, role: 'super_admin' },
    action: 'platform.super_admin_bootstrapped',
    entity: 'User',
    entityId: admin._id,
    entityLabel: admin.email,
    summary: `Initial Super Admin account created for ${admin.email}`,
  });

  res.status(201).json({
    message: 'Super Admin account created. You can now sign in to manage companies and subscriptions.',
    user: serializeUser(admin, null),
  });
});

// First-time single-company bootstrap (kept for clean onboarding when DB is empty)
router.post('/bootstrap', authLimiter, async (req, res) => {
  if ((await Company.countDocuments()) !== 0 || (await User.countDocuments({ isPlatformAdmin: false })) !== 0) {
    return res.status(409).json({ message: 'Initial setup has already been completed' });
  }

  const companyName = String(req.body.companyName || '').trim();
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').toLowerCase().trim();
  const password = String(req.body.password || '');
  const industry = ['general', 'pharmaceutical', 'it', 'manufacturing', 'construction', 'other'].includes(req.body.industry)
    ? req.body.industry
    : 'general';

  if (!companyName) return res.status(400).json({ message: 'Company name is required' });
  if (!name) return res.status(400).json({ message: 'Full name is required' });
  if (!email || !email.includes('@')) return res.status(400).json({ message: 'Valid email is required' });
  if (password.length < 8) return res.status(400).json({ message: 'Password must be at least 8 characters long' });

  const slug = makeSlug(companyName);
  if (!slug) return res.status(400).json({ message: 'Company name must contain letters or numbers' });
  if (await Company.exists({ slug })) {
    return res.status(409).json({ message: 'A company with this workspace code already exists' });
  }

  const starterPlan = await SubscriptionPlan.findOne({ code: 'professional' });
  const now = new Date();
  const expiry = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const company = await Company.create({
    name: companyName,
    slug,
    industry,
    email,
    isActive: true,
    subscriptionStatus: 'trial',
    plan: starterPlan?._id || null,
    planName: starterPlan?.name || 'Trial',
    planType: 'monthly',
    maxUsers: starterPlan?.maxUsers || 25,
    licenseStart: now,
    licenseExpiry: expiry,
    settings: {
      customFields: INDUSTRY_PRESETS[industry]?.fields || [],
    },
  });

  await Subscription.create({
    company: company._id,
    plan: starterPlan?._id || null,
    planName: company.planName,
    billingCycle: 'monthly',
    status: 'trial',
    startDate: now,
    endDate: expiry,
    maxUsers: company.maxUsers,
    price: 0,
    currency: company.currency,
    notes: 'Initial 30-day trial subscription',
  });

  await ensureDefaultPolicies(company._id);

  const user = await User.create({
    name,
    email,
    company: company._id,
    role: 'company_admin',
    additionalRoles: ['approver'],
    active: true,
    isOrganizationOwner: true,
    passwordHash: await bcrypt.hash(password, 10),
  });

  await logAudit({
    req,
    company: company._id,
    actor: { id: user._id, name: user.name, role: 'company_admin' },
    action: 'company.bootstrapped',
    entity: 'Company',
    entityId: company._id,
    entityLabel: company.name,
    summary: `Workspace "${company.name}" initialized with Company Admin ${user.email}`,
  });

  res.status(201).json({
    message: 'Company workspace and Admin account created. Sign in to continue.',
    user: serializeUser(user, company),
  });
});

// Public employee signup strictly disabled
router.post('/signup', (req, res) => {
  res.status(403).json({
    message: 'Public registration is disabled. Contact your Company Admin for an invitation link.',
  });
});

// Common login for both Super Admin and Company Users
router.post('/login', authLimiter, async (req, res) => {
  const email = String(req.body.email || '').toLowerCase().trim();
  const password = String(req.body.password || '');
  const companySlug = String(req.body.companySlug || '').trim().toLowerCase();

  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }

  let user = null;
  if (companySlug) {
    const company = await Company.findOne({ slug: companySlug });
    if (company) {
      user = await User.findOne({ email, company: company._id, deletedAt: null }).select('+passwordHash');
    }
  } else {
    // Prefer Super Admin if matched directly without workspace slug
    const platformAdmin = await User.findOne({ email, isPlatformAdmin: true, deletedAt: null }).select('+passwordHash');
    if (platformAdmin) {
      user = platformAdmin;
    } else {
      const matches = await User.find({ email, deletedAt: null }).select('+passwordHash').limit(2);
      if (matches.length > 1) {
        return res.status(400).json({
          code: 'WORKSPACE_REQUIRED',
          message: 'Multiple company workspaces use this email. Please enter your workspace code.',
        });
      }
      user = matches[0] || null;
    }
  }

  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }

  if (!user.active) {
    return res.status(403).json({
      message: 'Your account is inactive or awaiting invitation setup. Contact your administrator.',
    });
  }

  user.lastLoginAt = new Date();
  await user.save();

  const roles = getEffectiveRoles(user);
  if (roles.includes('super_admin')) {
    const token = issueToken(user);
    await logAudit({
      req,
      company: null,
      actor: { id: user._id, name: user.name, role: 'super_admin' },
      action: 'auth.login',
      entity: 'User',
      entityId: user._id,
      entityLabel: user.email,
      summary: 'Super Admin signed in',
    });
    return res.json({ token, user: serializeUser(user, null) });
  }

  if (!user.company) {
    return res.status(403).json({ message: 'Account is not assigned to a company workspace' });
  }

  const company = await Company.findById(user.company);
  const sub = getSubscriptionState(company);
  if (!sub.accessible) {
    // Still issue a short-lived read-only-for-/me token OR return clear 402 metadata
    return res.status(402).json({
      code: 'SUBSCRIPTION_BLOCKED',
      subscriptionStatus: sub.status,
      licenseExpiry: company?.licenseExpiry || null,
      companyName: company?.name || '',
      message: sub.reason,
    });
  }

  const token = issueToken(user);
  await logAudit({
    req,
    company: company._id,
    actor: { id: user._id, name: user.name, role: roles[0] },
    action: 'auth.login',
    entity: 'User',
    entityId: user._id,
    entityLabel: user.email,
    summary: `${user.name} signed in`,
  });

  res.json({ token, user: serializeUser(user, company) });
});

router.get('/me', authAllowExpired, async (req, res) => {
  const user = await User.findById(req.user.id).populate('department', 'name code');
  if (!user) return res.status(404).json({ message: 'User not found' });
  res.json(serializeUser(user, req.company));
});

router.post('/logout', authAllowExpired, async (req, res) => {
  await logAudit({
    req,
    company: req.user.companyId,
    action: 'auth.logout',
    entity: 'User',
    entityId: req.user.id,
    entityLabel: req.user.email,
    summary: `${req.user.name} signed out`,
  });
  res.json({ ok: true });
});

module.exports = router;
