const express = require('express');
const { PurchaseOrder, Requisition, Invoice } = require('../models');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

const router = express.Router();

router.get('/summary', auth, requireRole('finance', 'approver'), async (req, res) => {
  const [byVendor, totals, pendingRequisitions, invoiceStats] = await Promise.all([
    PurchaseOrder.aggregate([
      { $group: { _id: '$vendor', spend: { $sum: '$total' }, orders: { $sum: 1 } } },
      {
        $lookup: {
          from: 'vendors',
          localField: '_id',
          foreignField: '_id',
          as: 'vendor',
        },
      },
      { $unwind: '$vendor' },
      { $project: { _id: 0, vendor: '$vendor.name', spend: 1, orders: 1 } },
      { $sort: { spend: -1 } },
    ]),
    PurchaseOrder.aggregate([
      { $group: { _id: null, spend: { $sum: '$total' }, count: { $sum: 1 } } },
    ]),
    Requisition.countDocuments({ status: 'pending' }),
    Invoice.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  res.json({
    totalSpend: totals[0]?.spend || 0,
    poCount: totals[0]?.count || 0,
    pendingRequisitions,
    byVendor,
    invoiceStats: invoiceStats.map((s) => ({ status: s._id, count: s.count })),
  });
});

module.exports = router;
