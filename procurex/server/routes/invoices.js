const express = require('express');
const { PurchaseOrder, GoodsReceipt, Invoice, VendorPayment } = require('../models');
const auth = require('../middleware/auth');
const { requireTenant } = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { validateObjectId, isValidId } = require('../middleware/validateObjectId');
const { threeWayMatch, round2 } = require('../services/matchService');
const { nextSequence } = require('../services/counterService');
const { logAudit } = require('../services/auditService');
const { notifyRoles } = require('../services/notificationService');

const router = express.Router();
const canRead = requireRole('finance_manager', 'approver', 'company_admin');
const canWrite = requireRole('finance_manager', 'company_admin');

router.get('/', auth, requireTenant, canRead, async (req, res) => {
  const filter = { company: req.user.companyId };
  if (req.query.status && ['matched', 'mismatch'].includes(req.query.status)) filter.status = req.query.status;
  if (req.query.paymentStatus && ['unpaid', 'on_hold', 'verified', 'partially_paid', 'paid'].includes(req.query.paymentStatus)) {
    filter.paymentStatus = req.query.paymentStatus;
  }
  const list = await Invoice.find(filter)
    .populate('po', 'poNumber total status')
    .populate('vendor', 'name')
    .populate('verifiedBy', 'name')
    .populate('createdBy', 'name')
    .sort({ createdAt: -1 });
  res.json(list);
});

router.get('/:id', auth, requireTenant, canRead, validateObjectId('id'), async (req, res) => {
  const invoice = await Invoice.findOne({ _id: req.params.id, company: req.user.companyId })
    .populate('po', 'poNumber total items status')
    .populate('vendor', 'name email phone paymentTerms bankDetails')
    .populate('verifiedBy', 'name')
    .populate('discrepancyResolution.resolvedBy', 'name');
  if (!invoice) return res.status(404).json({ message: 'Invoice not found' });

  const payments = await VendorPayment.find({ company: req.user.companyId, invoice: invoice._id })
    .populate('recordedBy', 'name')
    .sort({ createdAt: -1 });

  res.json({ invoice, payments });
});

// Create invoice & immediately execute hardened 3-way matching
router.post('/', auth, requireTenant, canWrite, async (req, res) => {
  const { poId, invoiceNumber, invoiceDate, dueDate, items, notes, attachments } = req.body;
  const trimmedInv = String(invoiceNumber || '').trim();

  if (!isValidId(poId)) return res.status(400).json({ message: 'Valid PO ID is required' });
  if (!trimmedInv) return res.status(400).json({ message: 'Invoice number is required' });
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'At least one invoice line item is required' });
  }

  const po = await PurchaseOrder.findOne({ _id: poId, company: req.user.companyId });
  if (!po) return res.status(404).json({ message: 'Purchase order not found' });

  const dup = await Invoice.exists({ company: req.user.companyId, po: po._id, invoiceNumber: trimmedInv });
  if (dup) {
    return res.status(409).json({ message: `Invoice "${trimmedInv}" already exists for ${po.poNumber}` });
  }

  let subtotal = 0;
  let taxTotal = 0;
  const cleanItems = [];
  for (const i of items) {
    const itemName = String(i.item || '').trim();
    const qty = Number(i.qty);
    const unitPrice = Number(i.unitPrice);
    const taxRate = Number(i.taxRate ?? 0);

    if (!itemName) return res.status(400).json({ message: 'Each invoice line must have an item name' });
    if (!Number.isFinite(qty) || qty < 0) return res.status(400).json({ message: `Invalid billed quantity for "${itemName}"` });
    if (!Number.isFinite(unitPrice) || unitPrice < 0) return res.status(400).json({ message: `Invalid unit price for "${itemName}"` });
    if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) return res.status(400).json({ message: `Invalid tax rate for "${itemName}"` });

    const lineSub = qty * unitPrice;
    subtotal += lineSub;
    taxTotal += (lineSub * taxRate) / 100;
    cleanItems.push({
      lineId: i.lineId,
      product: isValidId(i.product) ? i.product : undefined,
      item: itemName,
      qty,
      unitPrice: round2(unitPrice),
      taxRate: round2(taxRate),
    });
  }

  subtotal = round2(subtotal);
  taxTotal = round2(taxTotal);
  const total = round2(subtotal + taxTotal);

  const grns = await GoodsReceipt.find({ po: po._id, company: req.user.companyId });
  const result = threeWayMatch(po, grns, { items: cleanItems }, {
    priceTolerancePercent: req.company?.settings?.allowPriceTolerancePercent || 0,
  });

  const holdOnMismatch = req.company?.settings?.holdPaymentOnMismatch !== false;
  const paymentStatus = !result.matched && holdOnMismatch ? 'on_hold' : 'unpaid';

  const invoice = await Invoice.create({
    po: po._id,
    vendor: po.vendor,
    company: req.user.companyId,
    invoiceNumber: trimmedInv,
    invoiceDate: invoiceDate ? new Date(invoiceDate) : new Date(),
    dueDate: dueDate ? new Date(dueDate) : null,
    items: cleanItems,
    subtotal,
    taxTotal,
    total,
    currency: po.currency || req.company?.currency || 'PKR',
    status: result.matched ? 'matched' : 'mismatch',
    issues: result.issues,
    paymentStatus,
    notes: String(notes || '').trim(),
    attachments: Array.isArray(attachments) ? attachments.filter((a) => a?.name && a?.url) : [],
    createdBy: req.user.id,
  });

  if (!result.matched) {
    await notifyRoles({
      companyId: req.user.companyId,
      roles: ['finance_manager', 'procurement_officer', 'company_admin'],
      excludeUserId: req.user.id,
      type: 'invoice.mismatch',
      title: `3-Way Match mismatch: ${trimmedInv}`,
      message: `Invoice ${trimmedInv} for ${po.poNumber} has ${result.issues.length} issue(s). Payment held.`,
      link: '/invoices',
      entity: 'Invoice',
      entityId: invoice._id,
    });
  }

  await logAudit({
    req,
    action: result.matched ? 'invoice.matched' : 'invoice.mismatch',
    entity: 'Invoice',
    entityId: invoice._id,
    entityLabel: trimmedInv,
    summary: `Recorded invoice ${trimmedInv} for ${po.poNumber} — ${result.matched ? 'Matched' : `${result.issues.length} mismatch issue(s)`}`,
    changes: { status: invoice.status, paymentStatus, issues: result.issues },
  });

  res.status(201).json(invoice);
});

// Resolve discrepancy on mismatched invoice
router.post('/:id/resolve', auth, requireTenant, canWrite, validateObjectId('id'), async (req, res) => {
  const note = String(req.body.note || '').trim();
  if (!note) return res.status(400).json({ message: 'Resolution note is required' });

  const invoice = await Invoice.findOne({ _id: req.params.id, company: req.user.companyId });
  if (!invoice) return res.status(404).json({ message: 'Invoice not found' });

  invoice.discrepancyResolution = {
    resolved: true,
    note,
    resolvedBy: req.user.id,
    resolvedAt: new Date(),
  };
  if (invoice.paymentStatus === 'on_hold') invoice.paymentStatus = 'unpaid';
  await invoice.save();

  await logAudit({
    req,
    action: 'invoice.discrepancy_resolved',
    entity: 'Invoice',
    entityId: invoice._id,
    entityLabel: invoice.invoiceNumber,
    summary: `Resolved discrepancy on invoice ${invoice.invoiceNumber}`,
    changes: { note },
  });

  res.json(invoice);
});

// Mark invoice as financially verified (ready for payment)
router.post('/:id/verify', auth, requireTenant, canWrite, validateObjectId('id'), async (req, res) => {
  const invoice = await Invoice.findOne({ _id: req.params.id, company: req.user.companyId });
  if (!invoice) return res.status(404).json({ message: 'Invoice not found' });

  if (invoice.status === 'mismatch' && !invoice.discrepancyResolution?.resolved) {
    return res.status(400).json({ message: 'Resolve 3-way match discrepancies before verifying payment' });
  }

  invoice.paymentStatus = 'verified';
  invoice.verifiedBy = req.user.id;
  invoice.verifiedAt = new Date();
  await invoice.save();

  await notifyRoles({
    companyId: req.user.companyId,
    roles: ['company_admin', 'finance_manager'],
    excludeUserId: req.user.id,
    type: 'payment.verified',
    title: `Invoice verified: ${invoice.invoiceNumber}`,
    message: `Invoice ${invoice.invoiceNumber} (${invoice.currency} ${invoice.total.toLocaleString()}) is verified for payment.`,
    link: '/invoices',
    entity: 'Invoice',
    entityId: invoice._id,
  });

  await logAudit({
    req,
    action: 'invoice.verified',
    entity: 'Invoice',
    entityId: invoice._id,
    entityLabel: invoice.invoiceNumber,
    summary: `Verified invoice ${invoice.invoiceNumber} for payment`,
  });

  res.json(invoice);
});

// Record vendor payment against verified invoice (no auto bank execution)
router.post('/:id/payments', auth, requireTenant, canWrite, validateObjectId('id'), async (req, res) => {
  const invoice = await Invoice.findOne({ _id: req.params.id, company: req.user.companyId });
  if (!invoice) return res.status(404).json({ message: 'Invoice not found' });

  if (!['verified', 'partially_paid'].includes(invoice.paymentStatus)) {
    return res.status(400).json({ message: 'Invoice must be verified before recording payment' });
  }

  const amount = round2(req.body.amount);
  const remaining = round2(invoice.total - (invoice.paidAmount || 0));
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ message: 'Payment amount must be greater than zero' });
  }
  if (amount > remaining + 0.01) {
    return res.status(400).json({ message: `Payment exceeds remaining balance (${remaining})` });
  }

  const method = ['bank_transfer', 'cheque', 'cash', 'online', 'other'].includes(req.body.method)
    ? req.body.method
    : 'bank_transfer';
  const paymentNumber = await nextSequence(req.user.companyId, 'payment', 'PAY');

  const payment = await VendorPayment.create({
    paymentNumber,
    company: req.user.companyId,
    invoice: invoice._id,
    po: invoice.po,
    vendor: invoice.vendor,
    amount,
    currency: invoice.currency || 'PKR',
    paymentDate: req.body.paymentDate ? new Date(req.body.paymentDate) : new Date(),
    method,
    referenceNumber: String(req.body.referenceNumber || '').trim(),
    notes: String(req.body.notes || '').trim(),
    recordedBy: req.user.id,
  });

  invoice.paidAmount = round2((invoice.paidAmount || 0) + amount);
  invoice.paymentStatus = invoice.paidAmount + 0.01 >= invoice.total ? 'paid' : 'partially_paid';
  await invoice.save();

  await logAudit({
    req,
    action: 'payment.recorded',
    entity: 'VendorPayment',
    entityId: payment._id,
    entityLabel: paymentNumber,
    summary: `Recorded payment ${paymentNumber} (${payment.currency} ${amount.toLocaleString()}) for invoice ${invoice.invoiceNumber}`,
  });

  res.status(201).json({ payment, invoice });
});

module.exports = router;
