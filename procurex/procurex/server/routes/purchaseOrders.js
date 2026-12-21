const express = require('express');
const { PurchaseOrder, Requisition, Vendor, GoodsReceipt, Invoice } = require('../models');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

const router = express.Router();

router.get('/', auth, async (req, res) => {
  const list = await PurchaseOrder.find()
    .populate('vendor', 'name')
    .populate('requisition', 'title')
    .sort({ createdAt: -1 });
  res.json(list);
});

// PO detail with its goods receipts and invoices
router.get('/:id', auth, async (req, res) => {
  const po = await PurchaseOrder.findById(req.params.id)
    .populate('vendor')
    .populate('requisition', 'title');
  if (!po) return res.status(404).json({ message: 'PO not found' });

  const [grns, invoices] = await Promise.all([
    GoodsReceipt.find({ po: po._id }).sort({ createdAt: 1 }),
    Invoice.find({ po: po._id }).sort({ createdAt: 1 }),
  ]);
  res.json({ po, grns, invoices });
});

// Create a PO from an approved requisition
router.post('/', auth, requireRole('finance'), async (req, res) => {
  const { requisitionId, vendorId } = req.body;

  const r = await Requisition.findById(requisitionId);
  if (!r || r.status !== 'approved') {
    return res.status(400).json({ message: 'Requisition must be approved first' });
  }

  const vendor = await Vendor.findById(vendorId);
  if (!vendor) return res.status(400).json({ message: 'Vendor not found' });

  const count = await PurchaseOrder.countDocuments();
  const po = await PurchaseOrder.create({
    poNumber: `PO-${String(count + 1).padStart(4, '0')}`,
    requisition: r._id,
    vendor: vendor._id,
      items: r.items.map((i) => ({
      product: i.product,
      category: i.category,
      item: i.item,
      unit: i.unit,
      qty: i.qty,
      unitPrice: i.unitPrice,
    })),
    total: r.total,
    createdBy: req.user.id,
  });

  r.status = 'ordered';
  await r.save();

  res.status(201).json(po);
});

module.exports = router;
