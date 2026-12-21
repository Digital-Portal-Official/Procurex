const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const {
  Company,
  User,
  SubscriptionPlan,
  Subscription,
  PaymentRecord,
  PlatformSettings,
  Requisition,
  PurchaseOrder,
  Invoice,
  AuditLog,
} = require('../models');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { validateObjectId, isValidId } = require('../middleware/validateObjectId');
const { INDUSTRY_PRESETS, SUBSCRIPTION_STATUSES } = require('../constants');
const { ensureDefaultPolicies } = require('../services/approvalService');
const { logAudit } = require('../services/auditService');

const router = express.Router();
const guard = [auth, requireRole('super_admin')];

function makeSlug(value) {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

// Platform-wide analytics & health overview
router.get('/dashboard', ...guard, async (req, res) => {
  const now = new Date();
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [
    totalCompanies,
    activeCompanies,
    trialCompanies,
    suspendedCompanies,
    expiredCompanies,
    expiringSoon,
    totalUsers,
    totalRevenueAgg,
    monthlyRevenue,
    recentCompanies,
    recentPayments,
    totalPOs,
  ] = await Promise.all([
    Company.countDocuments(),
    Company.countDocuments({ isActive: true, subscriptionStatus: 'active' }),
    Company.countDocuments({ isActive: true, subscriptionStatus: 'trial' }),
    Company.countDocuments({ $or: [{ isActive: false }, { subscriptionStatus: 'suspended' }] }),
    Company.countDocuments({
      $or: [{ subscriptionStatus: 'expired' }, { subscriptionStatus: { $in: ['active', 'trial'] }, licenseExpiry: { $lt: now } }],
    }),
    Company.find({
      isActive: true,
      subscriptionStatus: { $in: ['active', 'trial'] },
      licenseExpiry: { $gte: now, $lte: in7Days },
    }).select('name slug planName licenseExpiry subscriptionStatus'),
    User.countDocuments({ isPlatformAdmin: false, deletedAt: null }),
    PaymentRecord.aggregate([{ $match: { status: 'verified' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    PaymentRecord.aggregate([
      { $match: { status: 'verified' } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$paidAt' } },
          revenue: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 12 },
    ]),
    Company.find().sort({ createdAt: -1 }).limit(6).select('name slug planName subscriptionStatus isActive licenseExpiry createdAt'),
    PaymentRecord.find().populate('company', 'name slug').sort({ createdAt: -1 }).limit(6),
    PurchaseOrder.countDocuments(),
  ]);

  res.json({
    stats: {
      totalCompanies,
      activeCompanies,
      trialCompanies,
      suspendedCompanies,
      expiredCompanies,
      totalUsers,
      totalPOs,
      totalRevenue: totalRevenueAgg[0]?.total || 0,
    },
    expiringSoon,
    monthlyRevenue: monthlyRevenue.map((m) => ({ month: m._id, revenue: m.revenue, count: m.count })),
    recentCompanies,
    recentPayments,
    health: {
      api: 'healthy',
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      uptimeSeconds: Math.round(process.uptime()),
      memoryMB: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      nodeVersion: process.version,
      timestamp: new Date().toISOString(),
    },
  });
});

// List all companies with user counts & activity summary
router.get('/companies', ...guard, async (req, res) => {
  const filter = {};
  if (req.query.status && SUBSCRIPTION_STATUSES.includes(req.query.status)) {
    filter.subscriptionStatus = req.query.status;
  }
  if (req.query.search) {
    const rx = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { slug: rx }, { email: rx }];
  }

  const companies = await Company.find(filter).populate('plan', 'name code maxUsers').sort({ createdAt: -1 });
  const ids = companies.map((c) => c._id);

  const [userCounts, reqCounts, poCounts] = await Promise.all([
    User.aggregate([
      { $match: { company: { $in: ids }, deletedAt: null } },
      { $group: { _id: '$company', count: { $sum: 1 } } },
    ]),
    Requisition.aggregate([
      { $match: { company: { $in: ids } } },
      { $group: { _id: '$company', count: { $sum: 1 } } },
    ]),
    PurchaseOrder.aggregate([
      { $match: { company: { $in: ids } } },
      { $group: { _id: '$company', count: { $sum: 1 }, spend: { $sum: '$total' } } },
    ]),
  ]);

  const uMap = new Map(userCounts.map((x) => [String(x._id), x.count]));
  const rMap = new Map(reqCounts.map((x) => [String(x._id), x.count]));
  const pMap = new Map(poCounts.map((x) => [String(x._id), x]));

  res.json(
    companies.map((c) => ({
      ...c.toObject(),
      metrics: {
        users: uMap.get(String(c._id)) || 0,
        requisitions: rMap.get(String(c._id)) || 0,
        purchaseOrders: pMap.get(String(c._id))?.count || 0,
        totalSpend: pMap.get(String(c._id))?.spend || 0,
      },
    }))
  );
});

// Company detail with activity summary, admins, subscriptions & payments
router.get('/companies/:id', ...guard, validateObjectId('id'), async (req, res) => {
  const company = await Company.findById(req.params.id).populate('plan');
  if (!company) return res.status(404).json({ message: 'Company not found' });

  const [users, subscriptions, payments, reqCount, poCount, invCount, recentLogs] = await Promise.all([
    User.find({ company: company._id, deletedAt: null }).select('name email role active isOrganizationOwner lastLoginAt'),
    Subscription.find({ company: company._id }).sort({ createdAt: -1 }).limit(15),
    PaymentRecord.find({ company: company._id }).populate('verifiedBy', 'name').sort({ createdAt: -1 }).limit(20),
    Requisition.countDocuments({ company: company._id }),
    PurchaseOrder.countDocuments({ company: company._id }),
    Invoice.countDocuments({ company: company._id }),
    AuditLog.find({ company: company._id }).sort({ createdAt: -1 }).limit(15),
  ]);

  res.json({
    company,
    users,
    subscriptions,
    payments,
    metrics: { requisitions: reqCount, purchaseOrders: poCount, invoices: invCount },
    recentLogs,
  });
});

// Create a new company + initial Company Admin invite link
router.post('/companies', ...guard, async (req, res) => {
  const name = String(req.body.name || '').trim();
  const slug = makeSlug(req.body.slug || name);
  const industry = ['general', 'pharmaceutical', 'it', 'manufacturing', 'construction', 'other'].includes(req.body.industry)
    ? req.body.industry
    : 'general';
  const email = String(req.body.email || '').trim().toLowerCase();
  const phone = String(req.body.phone || '').trim();
  const address = String(req.body.address || '').trim();
  const currency = String(req.body.currency || 'PKR').trim().toUpperCase();
  const planType = req.body.planType === 'yearly' ? 'yearly' : 'monthly';
  const subscriptionStatus = SUBSCRIPTION_STATUSES.includes(req.body.subscriptionStatus)
    ? req.body.subscriptionStatus
    : 'trial';
  const adminName = String(req.body.adminName || '').trim();
  const adminEmail = String(req.body.adminEmail || email).trim().toLowerCase();
  const adminPassword = String(req.body.adminPassword || '');

  if (!name || !slug) return res.status(400).json({ message: 'Company name is required' });
  if (!adminName || !adminEmail || !adminEmail.includes('@')) {
    return res.status(400).json({ message: 'Initial Company Admin name and valid email are required' });
  }
  if (await Company.exists({ slug })) {
    return res.status(409).json({ message: `Workspace code "${slug}" is already taken` });
  }

  let plan = null;
  if (req.body.planId && isValidId(req.body.planId)) {
    plan = await SubscriptionPlan.findById(req.body.planId);
  }
  if (!plan) plan = await SubscriptionPlan.findOne({ code: 'starter' });

  const startDate = req.body.licenseStart ? new Date(req.body.licenseStart) : new Date();
  const defaultDurationDays = subscriptionStatus === 'trial' ? 14 : planType === 'yearly' ? 365 : 30;
  const endDate = req.body.licenseExpiry
    ? new Date(req.body.licenseExpiry)
    : new Date(startDate.getTime() + defaultDurationDays * 24 * 60 * 60 * 1000);

  const company = await Company.create({
    name,
    slug,
    industry,
    email: email || adminEmail,
    phone,
    address,
    currency,
    isActive: subscriptionStatus !== 'suspended' && subscriptionStatus !== 'cancelled',
    subscriptionStatus,
    plan: plan?._id || null,
    planName: plan?.name || 'Starter',
    planType,
    maxUsers: Number(req.body.maxUsers || plan?.maxUsers || 10),
    licenseStart: startDate,
    licenseExpiry: endDate,
    settings: {
      customFields: INDUSTRY_PRESETS[industry]?.fields || [],
    },
    createdBy: req.user.id,
  });

  await Subscription.create({
    company: company._id,
    plan: plan?._id || null,
    planName: company.planName,
    billingCycle: planType,
    status: subscriptionStatus,
    startDate,
    endDate,
    maxUsers: company.maxUsers,
    price: subscriptionStatus === 'trial' ? 0 : planType === 'yearly' ? plan?.yearlyPrice || 0 : plan?.monthlyPrice || 0,
    currency,
    notes: 'Initial subscription created by Super Admin',
    updatedBy: req.user.id,
  });

  await ensureDefaultPolicies(company._id);

  // Create initial Company Admin (invite link or optional direct password)
  let setupToken = null;
  let adminUser;
  if (adminPassword && adminPassword.length >= 8) {
    adminUser = await User.create({
      name: adminName,
      email: adminEmail,
      company: company._id,
      role: 'company_admin',
      additionalRoles: ['approver'],
      isOrganizationOwner: true,
      active: true,
      invitedBy: req.user.id,
      passwordHash: await bcrypt.hash(adminPassword, 10),
    });
  } else {
    setupToken = crypto.randomBytes(32).toString('hex');
    adminUser = await User.create({
      name: adminName,
      email: adminEmail,
      company: company._id,
      role: 'company_admin',
      additionalRoles: ['approver'],
      isOrganizationOwner: true,
      active: false,
      invitedBy: req.user.id,
      passwordHash: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10),
      setupTokenHash: crypto.createHash('sha256').update(setupToken).digest('hex'),
      setupExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
  }

  await logAudit({
    req,
    company: company._id,
    action: 'platform.company_created',
    entity: 'Company',
    entityId: company._id,
    entityLabel: company.name,
    summary: `Created company "${company.name}" (${company.slug}) on ${company.planName} plan`,
  });

  res.status(201).json({
    company,
    admin: { id: adminUser._id, name: adminUser.name, email: adminUser.email, active: adminUser.active },
    setupToken,
  });
});

// Edit company details, status, plan or dates
router.patch('/companies/:id', ...guard, validateObjectId('id'), async (req, res) => {
  const company = await Company.findById(req.params.id);
  if (!company) return res.status(404).json({ message: 'Company not found' });

  const fields = ['name', 'industry', 'email', 'phone', 'address', 'taxId', 'currency'];
  for (const f of fields) {
    if (req.body[f] !== undefined) company[f] = String(req.body[f]).trim();
  }
  if (req.body.isActive !== undefined) company.isActive = Boolean(req.body.isActive);
  if (req.body.subscriptionStatus && SUBSCRIPTION_STATUSES.includes(req.body.subscriptionStatus)) {
    company.subscriptionStatus = req.body.subscriptionStatus;
    if (req.body.subscriptionStatus === 'suspended' || req.body.subscriptionStatus === 'cancelled') {
      company.isActive = false;
    } else if (req.body.subscriptionStatus === 'active' || req.body.subscriptionStatus === 'trial') {
      company.isActive = true;
    }
  }
  if (req.body.planType && ['monthly', 'yearly'].includes(req.body.planType)) {
    company.planType = req.body.planType;
  }
  if (req.body.planId && isValidId(req.body.planId)) {
    const plan = await SubscriptionPlan.findById(req.body.planId);
    if (plan) {
      company.plan = plan._id;
      company.planName = plan.name;
      company.maxUsers = Number(req.body.maxUsers || plan.maxUsers);
    }
  } else if (req.body.maxUsers !== undefined) {
    const max = Number(req.body.maxUsers);
    if (Number.isFinite(max) && max >= 1) company.maxUsers = max;
  }
  if (req.body.licenseStart) company.licenseStart = new Date(req.body.licenseStart);
  if (req.body.licenseExpiry) company.licenseExpiry = new Date(req.body.licenseExpiry);

  await company.save();
  await logAudit({
    req,
    company: company._id,
    action: 'platform.company_updated',
    entity: 'Company',
    entityId: company._id,
    entityLabel: company.name,
    summary: `Updated company "${company.name}" (status: ${company.subscriptionStatus}, active: ${company.isActive})`,
  });

  res.json(company);
});

// Verify manual renewal payment & extend/reactivate subscription (never deletes company data!)
router.post('/companies/:id/renew', ...guard, validateObjectId('id'), async (req, res) => {
  const company = await Company.findById(req.params.id);
  if (!company) return res.status(404).json({ message: 'Company not found' });

  const billingCycle = req.body.billingCycle === 'yearly' ? 'yearly' : 'monthly';
  const durationMonths = Number(req.body.durationMonths || (billingCycle === 'yearly' ? 12 : 1));
  if (!Number.isFinite(durationMonths) || durationMonths < 1) {
    return res.status(400).json({ message: 'Duration must be at least 1 month' });
  }

  let plan = null;
  if (req.body.planId && isValidId(req.body.planId)) {
    plan = await SubscriptionPlan.findById(req.body.planId);
  } else if (company.plan) {
    plan = await SubscriptionPlan.findById(company.plan);
  }

  const amount = Number(
    req.body.amount !== undefined
      ? req.body.amount
      : billingCycle === 'yearly'
        ? plan?.yearlyPrice || 0
        : plan?.monthlyPrice || 0
  );
  if (!Number.isFinite(amount) || amount < 0) return res.status(400).json({ message: 'Invalid payment amount' });

  const now = new Date();
  const baseDate = company.licenseExpiry && company.licenseExpiry > now ? new Date(company.licenseExpiry) : now;
  const newExpiry = req.body.newExpiry ? new Date(req.body.newExpiry) : new Date(baseDate);
  if (!req.body.newExpiry) {
    newExpiry.setMonth(newExpiry.getMonth() + durationMonths);
  }

  const subscription = await Subscription.create({
    company: company._id,
    plan: plan?._id || company.plan || null,
    planName: plan?.name || company.planName || 'Standard',
    billingCycle,
    status: 'active',
    startDate: baseDate,
    endDate: newExpiry,
    maxUsers: Number(plan?.maxUsers || company.maxUsers || 10),
    price: amount,
    currency: company.currency || 'PKR',
    notes: String(req.body.notes || 'Manual payment verified & renewed').trim(),
    updatedBy: req.user.id,
  });

  const payment = await PaymentRecord.create({
    company: company._id,
    subscription: subscription._id,
    plan: plan?._id || company.plan || null,
    amount,
    currency: company.currency || 'PKR',
    billingCycle,
    paymentMethod: ['bank_transfer', 'cheque', 'cash', 'online', 'other'].includes(req.body.paymentMethod)
      ? req.body.paymentMethod
      : 'bank_transfer',
    referenceNumber: String(req.body.referenceNumber || '').trim(),
    paidAt: req.body.paidAt ? new Date(req.body.paidAt) : now,
    status: 'verified',
    verifiedBy: req.user.id,
    verifiedAt: now,
    periodStart: baseDate,
    periodEnd: newExpiry,
    notes: String(req.body.notes || '').trim(),
  });

  company.isActive = true;
  company.subscriptionStatus = 'active';
  company.planType = billingCycle;
  if (plan) {
    company.plan = plan._id;
    company.planName = plan.name;
    company.maxUsers = plan.maxUsers;
  }
  company.licenseExpiry = newExpiry;
  await company.save();

  await logAudit({
    req,
    company: company._id,
    action: 'platform.subscription_renewed',
    entity: 'Subscription',
    entityId: subscription._id,
    entityLabel: company.name,
    summary: `Verified payment of ${company.currency} ${amount.toLocaleString()} and renewed "${company.name}" until ${newExpiry.toLocaleDateString('en-GB')}`,
  });

  res.status(201).json({ company, subscription, payment });
});

// Subscription Plans CRUD
router.get('/plans', ...guard, async (req, res) => {
  res.json(await SubscriptionPlan.find().sort({ sortOrder: 1, monthlyPrice: 1 }));
});

router.post('/plans', ...guard, async (req, res) => {
  const name = String(req.body.name || '').trim();
  const code = makeSlug(req.body.code || name);
  const monthlyPrice = Number(req.body.monthlyPrice || 0);
  const yearlyPrice = Number(req.body.yearlyPrice || 0);
  const maxUsers = Number(req.body.maxUsers || 10);
  const features = Array.isArray(req.body.features) ? req.body.features.map(String) : [];

  if (!name || !code) return res.status(400).json({ message: 'Plan name is required' });
  if (await SubscriptionPlan.exists({ code })) return res.status(409).json({ message: 'Plan code already exists' });

  const plan = await SubscriptionPlan.create({
    name,
    code,
    description: String(req.body.description || '').trim(),
    monthlyPrice,
    yearlyPrice,
    currency: String(req.body.currency || 'PKR').toUpperCase(),
    maxUsers,
    features,
    isActive: true,
  });

  await logAudit({
    req,
    action: 'platform.plan_created',
    entity: 'SubscriptionPlan',
    entityId: plan._id,
    entityLabel: plan.name,
    summary: `Created subscription plan "${plan.name}"`,
  });

  res.status(201).json(plan);
});

router.patch('/plans/:id', ...guard, validateObjectId('id'), async (req, res) => {
  const plan = await SubscriptionPlan.findById(req.params.id);
  if (!plan) return res.status(404).json({ message: 'Plan not found' });

  if (req.body.name !== undefined) plan.name = String(req.body.name).trim();
  if (req.body.description !== undefined) plan.description = String(req.body.description).trim();
  if (req.body.monthlyPrice !== undefined) plan.monthlyPrice = Number(req.body.monthlyPrice);
  if (req.body.yearlyPrice !== undefined) plan.yearlyPrice = Number(req.body.yearlyPrice);
  if (req.body.maxUsers !== undefined) plan.maxUsers = Number(req.body.maxUsers);
  if (Array.isArray(req.body.features)) plan.features = req.body.features.map(String);
  if (req.body.isActive !== undefined) plan.isActive = Boolean(req.body.isActive);

  await plan.save();
  res.json(plan);
});

// All platform payment records
router.get('/payments', ...guard, async (req, res) => {
  const payments = await PaymentRecord.find()
    .populate('company', 'name slug')
    .populate('plan', 'name')
    .populate('verifiedBy', 'name')
    .sort({ createdAt: -1 })
    .limit(200);
  res.json(payments);
});

// Platform-level settings
router.get('/settings', ...guard, async (req, res) => {
  const settings = await PlatformSettings.findById('global');
  res.json(settings || { platformName: 'Ledger ProcureX' });
});

router.patch('/settings', ...guard, async (req, res) => {
  const update = {};
  for (const k of ['platformName', 'supportEmail', 'supportPhone', 'defaultCurrency', 'billingInstructions']) {
    if (req.body[k] !== undefined) update[k] = String(req.body[k]).trim();
  }
  if (req.body.defaultTrialDays !== undefined) {
    const days = Number(req.body.defaultTrialDays);
    if (Number.isFinite(days) && days >= 1 && days <= 365) update.defaultTrialDays = days;
  }
  if (req.body.allowMaintenanceMode !== undefined) {
    update.allowMaintenanceMode = Boolean(req.body.allowMaintenanceMode);
  }
  const settings = await PlatformSettings.findByIdAndUpdate('global', { $set: update }, { new: true, upsert: true });
  await logAudit({
    req,
    action: 'platform.settings_updated',
    entity: 'PlatformSettings',
    entityId: 'global',
    entityLabel: 'Platform Settings',
    summary: 'Updated global platform settings',
  });
  res.json(settings);
});

module.exports = router;
