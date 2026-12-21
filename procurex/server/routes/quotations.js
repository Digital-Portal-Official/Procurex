const express = require('express');
const { Quotation, Requisition, Vendor } = require('../models');
const auth = require('../middleware/auth');
const { requireTenant } = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { validateObjectId, isValidId } = require('../middleware/validateObjectId');
const { nextSequence } = require('../services/counterService');
const { logAudit } = require('../services/auditService');

const router = express.Router();
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const canRead = requireRole('procurement_officer', 'finance_manager', 'approver', 'company_admin');
const canManage = requireRole('procurement_officer', 'company_admin');

router.get('/', auth, requireTenant, canRead, async (req, res) => {
  const filter = { company: req.user.companyId };
  if (req.query.requisitionId && isValidId(req.query.requisitionId)) {
    filter.requisition = req.query.requisitionId;
  }
  const list = await Quotation.find(filter)
    .populate('requisition', 'requisitionNumber title total status')
    .populate('vendor', 'name email phone paymentTerms')
    .populate('selectedBy', 'name')
    .sort({ createdAt: -1 });
  res.json(list);
});

router.post('/', auth, requireTenant, canManage, async (req, res) => {
  const { requisitionId, vendorId, items, deliveryDays, validUntil, paymentTerms, notes, attachments } = req.body;
  if (!isValidId(requisitionId) || !isValidId(vendorId)) {
    return res.status(400).json({ message: 'Valid requisition and vendor are required' });
  }

  const [reqDoc, vendor] = await Promise.all([
    Requisition.findOne({ _id: requisitionId, company: req.user.companyId }),
    Vendor.findOne({ _id: vendorId, company: req.user.companyId, status: 'active' }),
  ]);
  if (!reqDoc || !['approved', 'ordered'].includes(reqDoc.status)) {
    return res.status(400).json({ message: 'Quotations can only be added for approved requisitions' });
  }
  if (!vendor) return res.status(400).json({ message: 'Active vendor not found' });
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'At least one quotation line item is required' });
  }

  let subtotal = 0;
  let taxTotal = 0;
  const cleanItems = [];
  for (const i of items) {
    const qty = Number(i.qty);
    const unitPrice = Number(i.unitPrice);
    const taxRate = Number(i.taxRate || 0);
    if (!i.item || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0) {
      return res.status(400).json({ message: 'Invalid quotation line item quantity or price' });
    }
    const lineTotal = qty * unitPrice;
    subtotal += lineTotal;
    taxTotal += (lineTotal * taxRate) / 100;
    cleanItems.push({
      lineId: i.lineId,
      product: isValidId(i.product) ? i.product : undefined,
      category: i.category || '',
      item: String(i.item).trim(),
      unit: i.unit || 'pcs',
      qty,
      unitPrice: round2(unitPrice),
      taxRate: round2(taxRate),
    });
  }

  subtotal = round2(subtotal);
  taxTotal = round2(taxTotal);
  const total = round2(subtotal + taxTotal);
  const rfqNumber = await nextSequence(req.user.companyId, 'quotation', 'QT');

  const quote = await Quotation.create({
    rfqNumber,
    company: req.user.companyId,
    requisition: reqDoc._id,
    vendor: vendor._id,
    items: cleanItems,
    subtotal,
    taxTotal,
    total,
    currency: req.company?.currency || 'PKR',
    deliveryDays: Number.isFinite(Number(deliveryDays)) ? Math.max(0, Number(deliveryDays)) : 7,
    validUntil: validUntil ? new Date(validUntil) : null,
    paymentTerms: String(paymentTerms || vendor.paymentTerms || 'Net 30').trim(),
    notes: String(notes || '').trim(),
    attachments: Array.isArray(attachments) ? attachments.filter((a) => a?.name && a?.url) : [],
    createdBy: req.user.id,
  });

  await logAudit({
    req,
    action: 'quotation.created',
    entity: 'Quotation',
    entityId: quote._id,
    entityLabel: rfqNumber,
    summary: `Recorded quotation ${rfqNumber} from ${vendor.name} for ${reqDoc.requisitionNumber || reqDoc.title}`,
  });

  res.status(201).json(await quote.populate(['vendor', 'requisition']));
});

router.post('/:id/select', auth, requireTenant, canManage, validateObjectId('id'), async (req, res) => {
  const justification = String(req.body.justification || '').trim();
  if (!justification) return res.status(400).json({ message: 'Vendor selection justification is required' });

  const quote = await Quotation.findOne({ _id: req.params.id, company: req.user.companyId }).populate('vendor', 'name');
  if (!quote) return res.status(404).json({ message: 'Quotation not found' });

  // Reject sibling quotes for the same requisition, select this one
  await Quotation.updateMany(
    { company: req.user.companyId, requisition: quote.requisition, _id: { $ne: quote._id } },
    { $set: { status: 'rejected' } }
  );

  quote.status = 'selected';
  quote.selectionJustification = justification;
  quote.selectedBy = req.user.id;
  quote.selectedAt = new Date();
  await quote.save();

  await logAudit({
    req,
    action: 'quotation.selected',
    entity: 'Quotation',
    entityId: quote._id,
    entityLabel: quote.rfqNumber,
    summary: `Selected vendor ${quote.vendor?.name || ''} via ${quote.rfqNumber}`,
    changes: { justification },
  });

  res.json(quote);
});

module.exports = router;
