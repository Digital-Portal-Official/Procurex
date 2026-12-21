const express = require('express');
const { PurchaseOrder, GoodsReceipt } = require('../models');
const auth = require('../middleware/auth');
const { requireTenant } = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { validateObjectId, isValidId } = require('../middleware/validateObjectId');
const { receiptStatus, sumReceived, lineKey } = require('../services/matchService');
const { nextSequence } = require('../services/counterService');
const { logAudit } = require('../services/auditService');
const { notifyRoles } = require('../services/notificationService');

const router = express.Router();
const canRead = requireRole('storekeeper', 'procurement_officer', 'finance_manager', 'approver', 'company_admin');
const canCreate = requireRole('storekeeper', 'finance_manager', 'company_admin');

router.get('/', auth, requireTenant, canRead, async (req, res) => {
  const filter = { company: req.user.companyId };
  if (req.query.status && ['completed', 'discrepancy'].includes(req.query.status)) {
    filter.status = req.query.status;
  }
  const list = await GoodsReceipt.find(filter)
    .populate('po', 'poNumber total status')
    .populate('vendor', 'name')
    .populate('receivedBy', 'name')
    .sort({ createdAt: -1 });
  res.json(list);
});

router.get('/:id', auth, requireTenant, canRead, validateObjectId('id'), async (req, res) => {
  const grn = await GoodsReceipt.findOne({ _id: req.params.id, company: req.user.companyId })
    .populate('po', 'poNumber total status items')
    .populate('vendor', 'name email phone')
    .populate('receivedBy', 'name');
  if (!grn) return res.status(404).json({ message: 'Goods receipt note not found' });
  res.json(grn);
});

router.post('/', auth, requireTenant, canCreate, async (req, res) => {
  const { poId, items, note, inspectionNotes, receivedDate, attachments } = req.body;
  if (!isValidId(poId)) return res.status(400).json({ message: 'Valid purchase order ID is required' });

  const po = await PurchaseOrder.findOne({ _id: poId, company: req.user.companyId });
  if (!po) return res.status(404).json({ message: 'Purchase order not found' });
  if (['cancelled', 'closed', 'received'].includes(po.status)) {
    return res.status(400).json({ message: `Cannot record GRN for a PO with status "${po.status}"` });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'Enter at least one received line item' });
  }

  const existingGrns = await GoodsReceipt.find({ po: po._id, company: req.user.companyId });
  const { totals: priorAccepted } = sumReceived(existingGrns);

  const seenKeys = new Set();
  const cleanLines = [];
  let hasDiscrepancy = false;

  for (const line of items) {
    const poLine =
      (line.lineId && po.items.find((p) => p.lineId === line.lineId)) ||
      po.items.find((p) => String(p.item).trim().toLowerCase() === String(line.item || '').trim().toLowerCase());

    if (!poLine) {
      return res.status(400).json({ message: `Item "${line.item || 'unknown'}" is not on ${po.poNumber}` });
    }

    const key = lineKey(poLine);
    if (seenKeys.has(key)) {
      return res.status(400).json({ message: `Duplicate item "${poLine.item}" in the same GRN` });
    }
    seenKeys.add(key);

    // Support both legacy { qty } and detailed { receivedQty, damagedQty, missingQty }
    const receivedQty = Number(line.receivedQty ?? line.qty ?? 0);
    const damagedQty = Number(line.damagedQty ?? 0);
    const missingQty = Number(line.missingQty ?? 0);

    if (!Number.isFinite(receivedQty) || receivedQty < 0) {
      return res.status(400).json({ message: `Received quantity for "${poLine.item}" must be a non-negative number` });
    }
    if (!Number.isFinite(damagedQty) || damagedQty < 0) {
      return res.status(400).json({ message: `Damaged quantity for "${poLine.item}" must be a non-negative number` });
    }
    if (!Number.isFinite(missingQty) || missingQty < 0) {
      return res.status(400).json({ message: `Missing quantity for "${poLine.item}" must be a non-negative number` });
    }
    if (damagedQty > receivedQty) {
      return res.status(400).json({ message: `Damaged quantity cannot exceed received quantity for "${poLine.item}"` });
    }

    const acceptedQty = receivedQty - damagedQty;
    if (receivedQty === 0 && missingQty === 0) continue;

    const alreadyGot = priorAccepted.get(key) || 0;
    const remaining = poLine.qty - alreadyGot;
    if (acceptedQty > remaining) {
      return res.status(400).json({
        message: `Accepted quantity (${acceptedQty}) for "${poLine.item}" exceeds remaining ordered quantity (${remaining})`,
      });
    }

    if (damagedQty > 0 || missingQty > 0) hasDiscrepancy = true;

    cleanLines.push({
      lineId: poLine.lineId,
      product: poLine.product,
      item: poLine.item,
      expectedQty: Math.max(0, remaining),
      qty: acceptedQty,
      receivedQty,
      damagedQty,
      missingQty,
      acceptedQty,
      conditionNotes: String(line.conditionNotes || '').trim(),
      customFields: line.customFields && typeof line.customFields === 'object' ? line.customFields : {},
    });
  }

  if (cleanLines.length === 0) {
    return res.status(400).json({ message: 'At least one item must have a received or missing quantity greater than zero' });
  }

  const grnNumber = await nextSequence(req.user.companyId, 'grn', 'GRN');
  const grn = await GoodsReceipt.create({
    grnNumber,
    po: po._id,
    vendor: po.vendor,
    company: req.user.companyId,
    receivedDate: receivedDate ? new Date(receivedDate) : new Date(),
    items: cleanLines,
    hasDiscrepancy,
    status: hasDiscrepancy ? 'discrepancy' : 'completed',
    note: String(note || '').trim(),
    inspectionNotes: String(inspectionNotes || '').trim(),
    attachments: Array.isArray(attachments) ? attachments.filter((a) => a?.name && a?.url) : [],
    receivedBy: req.user.id,
  });

  const allGrns = [...existingGrns, grn];
  po.status = receiptStatus(po, allGrns);
  await po.save();

  await notifyRoles({
    companyId: req.user.companyId,
    roles: hasDiscrepancy ? ['procurement_officer', 'finance_manager', 'company_admin'] : ['finance_manager'],
    excludeUserId: req.user.id,
    type: hasDiscrepancy ? 'grn.discrepancy' : 'grn.recorded',
    title: hasDiscrepancy ? `Delivery discrepancy: ${grnNumber}` : `Goods received: ${grnNumber}`,
    message: hasDiscrepancy
      ? `${grnNumber} for ${po.poNumber} reported damaged or missing items.`
      : `${grnNumber} recorded against ${po.poNumber}.`,
    link: `/purchase-orders/${po._id}`,
    entity: 'GoodsReceipt',
    entityId: grn._id,
  });

  await logAudit({
    req,
    action: hasDiscrepancy ? 'grn.discrepancy_reported' : 'grn.created',
    entity: 'GoodsReceipt',
    entityId: grn._id,
    entityLabel: grnNumber,
    summary: `Recorded ${grnNumber} for ${po.poNumber}${hasDiscrepancy ? ' (with discrepancies)' : ''}`,
  });

  res.status(201).json(grn);
});

module.exports = router;
