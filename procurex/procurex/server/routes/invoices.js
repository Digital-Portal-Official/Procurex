const express = require('express');
const { PurchaseOrder, GoodsReceipt, Invoice } = require('../models');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { threeWayMatch } = require('../services/matchService');

const router = express.Router();

router.get('/', auth, requireRole('finance', 'approver'), async (req, res) => {
  const list = await Invoice.find()
    .populate('po', 'poNumber')
    .sort({ createdAt: -1 });
  res.json(list);
});

// Body: { poId, invoiceNumber, items: [{ item, qty, unitPrice }] }
// Runs three-way match immediately and stores the result.
router.post('/', auth, requireRole('finance'), async (req, res) => {
  const { poId, invoiceNumber, items } = req.body;

  const po = await PurchaseOrder.findById(poId);
  if (!po) return res.status(404).json({ message: 'PO not found' });
  if (!invoiceNumber || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'Invoice number and items are required' });
  }

  const cleanItems = items.map((i) => ({
    item: i.item,
    qty: Number(i.qty),
    unitPrice: Number(i.unitPrice),
  }));
  const total = cleanItems.reduce((s, i) => s + i.qty * i.unitPrice, 0);

  const grns = await GoodsReceipt.find({ po: po._id });
  const result = threeWayMatch(po, grns, { items: cleanItems });

  const invoice = await Invoice.create({
    po: po._id,
    invoiceNumber,
    items: cleanItems,
    total,
    status: result.matched ? 'matched' : 'mismatch',
    issues: result.issues,
    createdBy: req.user.id,
  });

  res.status(201).json(invoice);
});

module.exports = router;
