const express = require('express');
const { Company, User, Subscription, PaymentRecord } = require('../models');
const auth = require('../middleware/auth');
const { requireTenant } = require('../middleware/auth');
const requireCompanyAdmin = require('../middleware/requireOwner');
const { INDUSTRY_PRESETS } = require('../constants');
const { logAudit } = require('../services/auditService');

const router = express.Router();

// Read current company profile & settings (any authenticated tenant user)
router.get('/profile', auth, requireTenant, async (req, res) => {
  const [company, activeUsers] = await Promise.all([
    Company.findById(req.user.companyId).populate('plan', 'name code maxUsers features monthlyPrice yearlyPrice'),
    User.countDocuments({ company: req.user.companyId, deletedAt: null, active: true }),
  ]);
  if (!company) return res.status(404).json({ message: 'Company not found' });
  res.json({
    company,
    activeUsers,
    industryPresets: INDUSTRY_PRESETS,
  });
});

// Update company profile & procurement settings (Company Admin only)
router.patch('/profile', auth, requireCompanyAdmin, async (req, res) => {
  const company = await Company.findById(req.user.companyId);
  if (!company) return res.status(404).json({ message: 'Company not found' });

  const allowed = ['name', 'industry', 'email', 'phone', 'address', 'taxId', 'currency'];
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      company[key] = typeof req.body[key] === 'string' ? req.body[key].trim() : req.body[key];
    }
  }

  if (req.body.settings && typeof req.body.settings === 'object') {
    const s = req.body.settings;
    if (s.defaultTaxRate !== undefined) {
      const rate = Number(s.defaultTaxRate);
      if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
        return res.status(400).json({ message: 'Default tax rate must be between 0 and 100' });
      }
      company.settings.defaultTaxRate = rate;
    }
    if (s.defaultPaymentTerms !== undefined) company.settings.defaultPaymentTerms = String(s.defaultPaymentTerms).trim();
    if (s.poTerms !== undefined) company.settings.poTerms = String(s.poTerms).trim();
    if (s.deliveryAddress !== undefined) company.settings.deliveryAddress = String(s.deliveryAddress).trim();
    if (s.holdPaymentOnMismatch !== undefined) company.settings.holdPaymentOnMismatch = Boolean(s.holdPaymentOnMismatch);
    if (s.requireQuotationBeforePO !== undefined) company.settings.requireQuotationBeforePO = Boolean(s.requireQuotationBeforePO);
    if (s.allowPriceTolerancePercent !== undefined) {
      const tol = Number(s.allowPriceTolerancePercent);
      if (!Number.isFinite(tol) || tol < 0 || tol > 20) {
        return res.status(400).json({ message: 'Price tolerance must be between 0 and 20%' });
      }
      company.settings.allowPriceTolerancePercent = tol;
    }
    if (Array.isArray(s.customFields)) {
      company.settings.customFields = s.customFields
        .filter((f) => f && f.key && f.label)
        .map((f) => ({
          key: String(f.key).trim().replace(/[^a-zA-Z0-9_]/g, ''),
          label: String(f.label).trim(),
          type: ['text', 'number', 'date', 'checkbox'].includes(f.type) ? f.type : 'text',
        }));
    }
  }

  await company.save();
  await logAudit({
    req,
    action: 'company.settings_updated',
    entity: 'Company',
    entityId: company._id,
    entityLabel: company.name,
    summary: 'Updated company profile and procurement settings',
  });

  res.json(company);
});

// View company subscription history & billing payments (Company Admin only, read-only)
router.get('/subscription', auth, requireCompanyAdmin, async (req, res) => {
  const [company, subscriptions, payments, activeUsers] = await Promise.all([
    Company.findById(req.user.companyId).populate('plan', 'name code features maxUsers monthlyPrice yearlyPrice'),
    Subscription.find({ company: req.user.companyId }).sort({ createdAt: -1 }).limit(20),
    PaymentRecord.find({ company: req.user.companyId }).sort({ createdAt: -1 }).limit(20),
    User.countDocuments({ company: req.user.companyId, deletedAt: null, active: true }),
  ]);
  res.json({ company, activeUsers, subscriptions, payments });
});

module.exports = router;
