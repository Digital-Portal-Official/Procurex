const express = require('express');
const crypto = require('crypto');
const { PurchaseOrder, Requisition, Quotation, Vendor, GoodsReceipt, Invoice, VendorPayment } = require('../models');
const auth = require('../middleware/auth');
const { requireTenant } = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { validateObjectId, isValidId } = require('../middleware/validateObjectId');
const { hasAnyRole } = require('../constants');
const { nextSequence } = require('../services/counterService');
const { logAudit } = require('../services/auditService');
const { notifyRoles } = require('../services/notificationService');

const router = express.Router();
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const canListAll = (user) =>
  hasAnyRole(user, ['company_admin', 'procurement_officer', 'storekeeper', 'finance_manager', 'approver']);

router.get('/', auth, requireTenant, async (req, res) => {
  const filter = { company: req.user.companyId };
  if (req.query.status && ['open', 'sent', 'partially_received', 'received', 'closed', 'cancelled'].includes(req.query.status)) {
    filter.status = req.query.status;
  }
  if (req.query.search) {
    const rx = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ poNumber: rx }];
  }

  if (!canListAll(req.user)) {
    // Requesters may ONLY see POs created from their own requisitions
    const ownReqIds = await Requisition.find({ company: req.user.companyId, requester: req.user.id }).distinct('_id');
    filter.requisition = { $in: ownReqIds };
  }

  const list = await PurchaseOrder.find(filter)
    .populate('vendor', 'name email phone paymentTerms')
    .populate('requisition', 'requisitionNumber title requester department')
    .sort({ createdAt: -1 });
  res.json(list);
});

router.get('/:id', auth, requireTenant, validateObjectId('id'), async (req, res) => {
  const po = await PurchaseOrder.findOne({ _id: req.params.id, company: req.user.companyId })
    .populate('vendor')
    .populate('requisition', 'requisitionNumber title requester department justification approvals')
    .populate('quotation', 'rfqNumber deliveryDays paymentTerms selectionJustification')
    .populate('createdBy', 'name email')
    .populate('authorizedBy', 'name email');

  if (!po) return res.status(404).json({ message: 'Purchase order not found' });

  if (!canListAll(req.user) && String(po.requisition?.requester || '') !== req.user.id) {
    return res.status(403).json({ message: 'You do not have permission to view this purchase order' });
  }

  const [grns, invoices, payments] = await Promise.all([
    GoodsReceipt.find({ company: req.user.companyId, po: po._id })
      .populate('receivedBy', 'name')
      .sort({ createdAt: 1 }),
    hasAnyRole(req.user, ['company_admin', 'finance_manager', 'procurement_officer', 'approver'])
      ? Invoice.find({ company: req.user.companyId, po: po._id })
          .populate('createdBy', 'name')
          .populate('verifiedBy', 'name')
          .sort({ createdAt: 1 })
      : Promise.resolve([]),
    hasAnyRole(req.user, ['company_admin', 'finance_manager'])
      ? VendorPayment.find({ company: req.user.companyId, po: po._id })
          .populate('recordedBy', 'name')
          .sort({ createdAt: -1 })
      : Promise.resolve([]),
  ]);

  res.json({ po, grns, invoices, payments });
});

// Create PO atomically from an approved requisition (and optional selected quotation)
router.post('/', auth, requireTenant, requireRole('procurement_officer', 'finance_manager', 'company_admin'), async (req, res) => {
  const { requisitionId, vendorId, quotationId, deliveryAddress, paymentTerms, expectedDeliveryDate, notes } = req.body;
  if (!isValidId(requisitionId) || !isValidId(vendorId)) {
    return res.status(400).json({ message: 'Valid requisition and vendor are required' });
  }

  const vendor = await Vendor.findOne({ _id: vendorId, company: req.user.companyId, status: 'active' });
  if (!vendor) return res.status(400).json({ message: 'Active vendor not found' });

  // Atomic check & reserve to prevent duplicate PO creation races
  const reqDoc = await Requisition.findOneAndUpdate(
    { _id: requisitionId, company: req.user.companyId, status: 'approved' },
    { $set: { status: 'ordered' } },
    { new: true }
  );
  if (!reqDoc) {
    return res.status(409).json({ message: 'Requisition must be approved and not already converted to a PO' });
  }

  try {
    let selectedQuote = null;
    if (quotationId) {
      if (!isValidId(quotationId)) throw Object.assign(new Error('Invalid quotation ID'), { status: 400 });
      selectedQuote = await Quotation.findOne({ _id: quotationId, company: req.user.companyId, requisition: reqDoc._id });
      if (!selectedQuote) throw Object.assign(new Error('Quotation not found for this requisition'), { status: 400 });
    } else if (req.company?.settings?.requireQuotationBeforePO) {
      const existingSelected = await Quotation.findOne({ company: req.user.companyId, requisition: reqDoc._id, status: 'selected' });
      if (!existingSelected) {
        throw Object.assign(new Error('Company policy requires a selected vendor quotation before creating a PO'), { status: 400 });
      }
      selectedQuote = existingSelected;
    }

    const sourceItems = selectedQuote?.items?.length ? selectedQuote.items : reqDoc.items;
    let subtotal = 0;
    let taxTotal = 0;
    const poItems = sourceItems.map((i) => {
      const lineSub = Number(i.qty) * Number(i.unitPrice);
      const rate = Number(i.taxRate ?? req.company?.settings?.defaultTaxRate ?? 0);
      subtotal += lineSub;
      taxTotal += (lineSub * rate) / 100;
      return {
        lineId: i.lineId || crypto.randomUUID(),
        product: i.product,
        category: i.category || '',
        item: i.item,
        description: i.description || '',
        unit: i.unit || 'pcs',
        qty: Number(i.qty),
        unitPrice: round2(i.unitPrice),
        taxRate: round2(rate),
        customFields: i.customFields || {},
      };
    });

    subtotal = round2(subtotal);
    taxTotal = round2(taxTotal);
    const total = round2(subtotal + taxTotal);
    const poNumber = await nextSequence(req.user.companyId, 'purchaseOrder', 'PO');

    const lastApproval = [...(reqDoc.approvals || [])].reverse().find((a) => a.status === 'approved');
    const po = await PurchaseOrder.create({
      poNumber,
      company: req.user.companyId,
      requisition: reqDoc._id,
      quotation: selectedQuote?._id || null,
      vendor: vendor._id,
      items: poItems,
      subtotal,
      taxTotal,
      total,
      currency: req.company?.currency || 'PKR',
      deliveryAddress: String(deliveryAddress || req.company?.settings?.deliveryAddress || '').trim(),
      paymentTerms: String(paymentTerms || selectedQuote?.paymentTerms || vendor.paymentTerms || req.company?.settings?.defaultPaymentTerms || 'Net 30').trim(),
      expectedDeliveryDate: expectedDeliveryDate ? new Date(expectedDeliveryDate) : null,
      terms: req.company?.settings?.poTerms || '',
      notes: String(notes || '').trim(),
      status: 'open',
      authorizedBy: lastApproval?.approver || null,
      createdBy: req.user.id,
    });

    await notifyRoles({
      companyId: req.user.companyId,
      roles: ['storekeeper', 'finance_manager'],
      excludeUserId: req.user.id,
      type: 'po.created',
      title: `New PO issued: ${poNumber}`,
      message: `${poNumber} created for ${vendor.name} (${po.currency} ${total.toLocaleString()})`,
      link: `/purchase-orders/${po._id}`,
      entity: 'PurchaseOrder',
      entityId: po._id,
    });

    await logAudit({
      req,
      action: 'po.created',
      entity: 'PurchaseOrder',
      entityId: po._id,
      entityLabel: poNumber,
      summary: `Created ${poNumber} for ${vendor.name} from ${reqDoc.requisitionNumber || reqDoc.title}`,
    });

    res.status(201).json(po);
  } catch (err) {
    // Roll back requisition status if PO creation failed
    await Requisition.updateOne({ _id: reqDoc._id, company: req.user.companyId }, { $set: { status: 'approved' } });
    throw err;
  }
});

// Mark PO as sent / closed / cancelled
router.patch('/:id/status', auth, requireTenant, requireRole('procurement_officer', 'finance_manager', 'company_admin'), validateObjectId('id'), async (req, res) => {
  const { status } = req.body;
  if (!['sent', 'closed', 'cancelled'].includes(status)) {
    return res.status(400).json({ message: 'Status must be sent, closed, or cancelled' });
  }

  const po = await PurchaseOrder.findOne({ _id: req.params.id, company: req.user.companyId });
  if (!po) return res.status(404).json({ message: 'Purchase order not found' });

  if (status === 'cancelled' && ['partially_received', 'received', 'closed'].includes(po.status)) {
    return res.status(400).json({ message: 'Cannot cancel a PO that has already received goods' });
  }

  po.status = status;
  if (status === 'sent' && !po.sentAt) po.sentAt = new Date();
  await po.save();

  await logAudit({
    req,
    action: `po.${status}`,
    entity: 'PurchaseOrder',
    entityId: po._id,
    entityLabel: po.poNumber,
    summary: `Marked ${po.poNumber} as ${status}`,
  });

  res.json(po);
});

module.exports = router;
