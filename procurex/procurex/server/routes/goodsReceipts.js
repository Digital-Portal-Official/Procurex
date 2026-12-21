const express = require('express');
const { PurchaseOrder, GoodsReceipt } = require('../models');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { receiptStatus } = require('../services/matchService');

const router = express.Router();

// Body: { poId, items: [{ item, qty }], note? }
router.post('/', auth, requireRole('requester', 'finance'), async (req, res) => {
  const { poId, items, note } = req.body;

  const po = await PurchaseOrder.findById(poId);
  if (!po) return res.status(404).json({ message: 'PO not found' });
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'Enter received quantities' });
  }

  for (const line of items) {
    if (!po.items.some((p) => p.item === line.item)) {
      return res.status(400).json({ message: `${line.item} is not on this PO` });
    }
  }

  const grn = await GoodsReceipt.create({
    po: po._id,
    items: items.map((i) => ({ item: i.item, qty: Number(i.qty) })),
    note,
    receivedBy: req.user.id,
  });

  const grns = await GoodsReceipt.find({ po: po._id });
  po.status = receiptStatus(po, grns);
  await po.save();

  res.status(201).json(grn);
});

module.exports = router;
