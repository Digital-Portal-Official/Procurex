const express = require('express');
const { Vendor, PurchaseOrder, Invoice } = require('../models');
const auth = require('../middleware/auth');
const { requireTenant } = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { validateObjectId } = require('../middleware/validateObjectId');
const { logAudit } = require('../services/auditService');

const router = express.Router();
const canRead = requireRole('procurement_officer', 'finance_manager', 'approver', 'company_admin');
const canManage = requireRole('procurement_officer', 'finance_manager', 'company_admin');

router.get('/', auth, requireTenant, canRead, async (req, res) => {
  const filter = { company: req.user.companyId };
  if (req.query.status && ['active', 'inactive', 'blacklisted'].includes(req.query.status)) {
    filter.status = req.query.status;
  }
  if (req.query.search) {
    const rx = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { contactPerson: rx }, { email: rx }, { category: rx }];
  }
  res.json(await Vendor.find(filter).sort({ name: 1 }));
});

router.get('/:id', auth, requireTenant, canRead, validateObjectId('id'), async (req, res) => {
  const vendor = await Vendor.findOne({ _id: req.params.id, company: req.user.companyId });
  if (!vendor) return res.status(404).json({ message: 'Vendor not found' });

  const [purchaseOrders, invoices] = await Promise.all([
    PurchaseOrder.find({ company: req.user.companyId, vendor: vendor._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .select('poNumber total status createdAt'),
    Invoice.find({ company: req.user.companyId, vendor: vendor._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .select('invoiceNumber total status paymentStatus createdAt'),
  ]);

  const totalSpend = purchaseOrders.reduce((s, p) => s + Number(p.total || 0), 0);
  res.json({ vendor, purchaseOrders, invoices, totalSpend });
});

router.post('/', auth, requireTenant, canManage, async (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!name) return res.status(400).json({ message: 'Vendor name is required' });
  if (await Vendor.exists({ company: req.user.companyId, name })) {
    return res.status(409).json({ message: 'A vendor with this name already exists' });
  }

  const vendor = await Vendor.create({
    company: req.user.companyId,
    name,
    contactPerson: String(req.body.contactPerson || '').trim(),
    email: String(req.body.email || '').trim().toLowerCase(),
    phone: String(req.body.phone || '').trim(),
    address: String(req.body.address || '').trim(),
    taxId: String(req.body.taxId || '').trim(),
    category: String(req.body.category || '').trim(),
    paymentTerms: String(req.body.paymentTerms || 'Net 30').trim(),
    bankDetails: {
      bankName: String(req.body.bankDetails?.bankName || '').trim(),
      accountTitle: String(req.body.bankDetails?.accountTitle || '').trim(),
      accountNumber: String(req.body.bankDetails?.accountNumber || '').trim(),
      iban: String(req.body.bankDetails?.iban || '').trim(),
    },
    status: ['active', 'inactive', 'blacklisted'].includes(req.body.status) ? req.body.status : 'active',
    notes: String(req.body.notes || '').trim(),
    documents: Array.isArray(req.body.documents) ? req.body.documents.filter((d) => d?.name && d?.url) : [],
    createdBy: req.user.id,
  });

  await logAudit({
    req,
    action: 'vendor.created',
    entity: 'Vendor',
    entityId: vendor._id,
    entityLabel: vendor.name,
    summary: `Registered vendor "${vendor.name}"`,
  });

  res.status(201).json(vendor);
});

router.patch('/:id', auth, requireTenant, canManage, validateObjectId('id'), async (req, res) => {
  const vendor = await Vendor.findOne({ _id: req.params.id, company: req.user.companyId });
  if (!vendor) return res.status(404).json({ message: 'Vendor not found' });

  const fields = ['name', 'contactPerson', 'email', 'phone', 'address', 'taxId', 'category', 'paymentTerms', 'notes'];
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      const val = String(req.body[f]).trim();
      if (f === 'name') {
        if (!val) return res.status(400).json({ message: 'Vendor name cannot be empty' });
        const dup = await Vendor.exists({ company: req.user.companyId, name: val, _id: { $ne: vendor._id } });
        if (dup) return res.status(409).json({ message: 'Another vendor already uses this name' });
      }
      vendor[f] = f === 'email' ? val.toLowerCase() : val;
    }
  }
  if (req.body.bankDetails && typeof req.body.bankDetails === 'object') {
    vendor.bankDetails = {
      bankName: String(req.body.bankDetails.bankName ?? vendor.bankDetails?.bankName ?? '').trim(),
      accountTitle: String(req.body.bankDetails.accountTitle ?? vendor.bankDetails?.accountTitle ?? '').trim(),
      accountNumber: String(req.body.bankDetails.accountNumber ?? vendor.bankDetails?.accountNumber ?? '').trim(),
      iban: String(req.body.bankDetails.iban ?? vendor.bankDetails?.iban ?? '').trim(),
    };
  }
  if (req.body.status && ['active', 'inactive', 'blacklisted'].includes(req.body.status)) {
    vendor.status = req.body.status;
  }
  if (Array.isArray(req.body.documents)) {
    vendor.documents = req.body.documents.filter((d) => d?.name && d?.url);
  }

  await vendor.save();
  await logAudit({
    req,
    action: 'vendor.updated',
    entity: 'Vendor',
    entityId: vendor._id,
    entityLabel: vendor.name,
    summary: `Updated vendor "${vendor.name}"`,
  });

  res.json(vendor);
});

module.exports = router;
