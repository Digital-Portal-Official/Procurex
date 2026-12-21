const express = require('express');
const mongoose = require('mongoose');
const { PurchaseOrder, Requisition, Invoice, GoodsReceipt, Vendor, AuditLog } = require('../models');
const auth = require('../middleware/auth');
const { requireTenant } = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { hasAnyRole } = require('../constants');

const router = express.Router();

// Role-scoped dashboard summary (everyone only sees authorized metrics!)
router.get('/dashboard', auth, requireTenant, async (req, res) => {
  const companyId = new mongoose.Types.ObjectId(req.user.companyId);
  const roles = new Set(req.user.roles || [req.user.role]);
  const canSeeCompanyWide = hasAnyRole(req.user, ['company_admin', 'finance_manager', 'approver', 'procurement_officer']);

  const reqFilter = { company: companyId };
  if (!canSeeCompanyWide) reqFilter.requester = new mongoose.Types.ObjectId(req.user.id);

  const [
    pendingReqs,
    approvedReqs,
    rejectedReqs,
    openPOs,
    receivedPOs,
    grnDiscrepancies,
    invoiceMismatch,
    invoiceOnHold,
    recentReqs,
    recentActivity,
    spendAgg,
    monthlySpend,
  ] = await Promise.all([
    Requisition.countDocuments({ ...reqFilter, status: 'pending' }),
    Requisition.countDocuments({ ...reqFilter, status: 'approved' }),
    Requisition.countDocuments({ ...reqFilter, status: 'rejected' }),
    canSeeCompanyWide || roles.has('storekeeper')
      ? PurchaseOrder.countDocuments({ company: companyId, status: { $in: ['open', 'sent', 'partially_received'] } })
      : Promise.resolve(0),
    canSeeCompanyWide || roles.has('storekeeper')
      ? PurchaseOrder.countDocuments({ company: companyId, status: { $in: ['received', 'closed'] } })
      : Promise.resolve(0),
    canSeeCompanyWide || roles.has('storekeeper')
      ? GoodsReceipt.countDocuments({ company: companyId, hasDiscrepancy: true })
      : Promise.resolve(0),
    hasAnyRole(req.user, ['company_admin', 'finance_manager'])
      ? Invoice.countDocuments({ company: companyId, status: 'mismatch' })
      : Promise.resolve(0),
    hasAnyRole(req.user, ['company_admin', 'finance_manager'])
      ? Invoice.countDocuments({ company: companyId, paymentStatus: 'on_hold' })
      : Promise.resolve(0),
    Requisition.find(reqFilter)
      .populate('requester', 'name')
      .sort({ createdAt: -1 })
      .limit(6)
      .select('requisitionNumber title total status priority createdAt requester'),
    AuditLog.find(canSeeCompanyWide ? { company: companyId } : { company: companyId, actor: req.user.id })
      .sort({ createdAt: -1 })
      .limit(8)
      .select('actorName action entity summary createdAt'),
    canSeeCompanyWide
      ? PurchaseOrder.aggregate([
          { $match: { company: companyId, status: { $ne: 'cancelled' } } },
          { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
        ])
      : Promise.resolve([]),
    canSeeCompanyWide
      ? PurchaseOrder.aggregate([
          { $match: { company: companyId, status: { $ne: 'cancelled' } } },
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
              spend: { $sum: '$total' },
              orders: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
          { $limit: 12 },
        ])
      : Promise.resolve([]),
  ]);

  // Assigned approval count for current user
  let myPendingApprovals = 0;
  if (hasAnyRole(req.user, ['approver', 'finance_manager', 'company_admin'])) {
    const queueDocs = await Requisition.find({ company: companyId, status: 'pending' }).select('requester currentLevel approvals');
    myPendingApprovals = queueDocs.filter((r) => {
      if (String(r.requester) === req.user.id) return false;
      const step = r.approvals.find((a) => a.level === r.currentLevel && a.status === 'pending');
      if (!step) return false;
      const stepRole = step.role === 'finance' ? 'finance_manager' : step.role;
      return roles.has(stepRole) || roles.has('company_admin');
    }).length;
  }

  res.json({
    stats: {
      pendingRequisitions: pendingReqs,
      approvedRequisitions: approvedReqs,
      rejectedRequisitions: rejectedReqs,
      myPendingApprovals,
      openPurchaseOrders: openPOs,
      receivedPurchaseOrders: receivedPOs,
      grnDiscrepancies,
      invoiceMismatches: invoiceMismatch,
      invoicesOnHold: invoiceOnHold,
      totalSpend: spendAgg[0]?.total || 0,
      poCount: spendAgg[0]?.count || 0,
    },
    monthlySpend: monthlySpend.map((m) => ({ month: m._id, spend: m.spend, orders: m.orders })),
    recentRequisitions: recentReqs,
    recentActivity,
  });
});

// Detailed analytics report (finance, approver, procurement officer, company admin)
router.get('/summary', auth, requireTenant, requireRole('finance_manager', 'approver', 'procurement_officer', 'company_admin'), async (req, res) => {
  const companyId = new mongoose.Types.ObjectId(req.user.companyId);
  const dateFilter = {};
  if (req.query.from) dateFilter.$gte = new Date(req.query.from);
  if (req.query.to) {
    const to = new Date(req.query.to);
    to.setHours(23, 59, 59, 999);
    dateFilter.$lte = to;
  }
  const hasDate = Object.keys(dateFilter).length > 0;
  const poMatch = { company: companyId, status: { $ne: 'cancelled' }, ...(hasDate ? { createdAt: dateFilter } : {}) };
  const reqMatch = { company: companyId, ...(hasDate ? { createdAt: dateFilter } : {}) };
  const invMatch = { company: companyId, ...(hasDate ? { createdAt: dateFilter } : {}) };
  const grnMatch = { company: companyId, ...(hasDate ? { createdAt: dateFilter } : {}) };

  const [
    byVendor,
    byDepartment,
    monthlySpend,
    totals,
    requisitionStats,
    poStats,
    invoiceStats,
    paymentStats,
    grnDiscrepancies,
    approvedCycleDocs,
    vendorCount,
  ] = await Promise.all([
    PurchaseOrder.aggregate([
      { $match: poMatch },
      { $group: { _id: '$vendor', spend: { $sum: '$total' }, orders: { $sum: 1 } } },
      { $lookup: { from: 'vendors', localField: '_id', foreignField: '_id', as: 'vendor' } },
      { $unwind: '$vendor' },
      { $project: { _id: 0, vendor: '$vendor.name', spend: 1, orders: 1 } },
      { $sort: { spend: -1 } },
    ]),
    Requisition.aggregate([
      { $match: { ...reqMatch, status: { $in: ['approved', 'ordered'] } } },
      { $group: { _id: { $ifNull: ['$department', 'Unassigned'] }, spend: { $sum: '$total' }, count: { $sum: 1 } } },
      { $project: { _id: 0, department: { $cond: [{ $eq: ['$_id', ''] }, 'Unassigned', '$_id'] }, spend: 1, count: 1 } },
      { $sort: { spend: -1 } },
    ]),
    PurchaseOrder.aggregate([
      { $match: poMatch },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, spend: { $sum: '$total' }, orders: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    PurchaseOrder.aggregate([
      { $match: poMatch },
      { $group: { _id: null, spend: { $sum: '$total' }, count: { $sum: 1 } } },
    ]),
    Requisition.aggregate([
      { $match: reqMatch },
      { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$total' } } },
    ]),
    PurchaseOrder.aggregate([
      { $match: { company: companyId, ...(hasDate ? { createdAt: dateFilter } : {}) } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Invoice.aggregate([
      { $match: invMatch },
      { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$total' } } },
    ]),
    Invoice.aggregate([
      { $match: invMatch },
      { $group: { _id: '$paymentStatus', count: { $sum: 1 }, amount: { $sum: '$total' } } },
    ]),
    GoodsReceipt.countDocuments({ ...grnMatch, hasDiscrepancy: true }),
    Requisition.find({ ...reqMatch, status: { $in: ['approved', 'ordered'] } }).select('createdAt approvals').limit(200),
    Vendor.countDocuments({ company: companyId, status: 'active' }),
  ]);

  // Average approval cycle time in hours
  let totalHours = 0;
  let cycleSamples = 0;
  for (const r of approvedCycleDocs) {
    const lastApproved = [...(r.approvals || [])].reverse().find((a) => a.status === 'approved' && a.at);
    if (lastApproved?.at && r.createdAt) {
      totalHours += Math.max(0, (new Date(lastApproved.at) - new Date(r.createdAt)) / (1000 * 60 * 60));
      cycleSamples += 1;
    }
  }

  const pendingRequisitions = requisitionStats.find((s) => s._id === 'pending')?.count || 0;
  const mismatchCount = invoiceStats.find((s) => s._id === 'mismatch')?.count || 0;

  res.json({
    totalSpend: totals[0]?.spend || 0,
    poCount: totals[0]?.count || 0,
    vendorCount,
    pendingRequisitions,
    grnDiscrepancies,
    invoiceMismatches: mismatchCount,
    avgApprovalCycleHours: cycleSamples > 0 ? Math.round((totalHours / cycleSamples) * 10) / 10 : 0,
    byVendor,
    byDepartment,
    monthlySpend: monthlySpend.map((m) => ({ month: m._id, spend: m.spend, orders: m.orders })),
    requisitionStats: requisitionStats.map((s) => ({ status: s._id, count: s.count, amount: s.amount })),
    poStats: poStats.map((s) => ({ status: s._id, count: s.count })),
    invoiceStats: invoiceStats.map((s) => ({ status: s._id, count: s.count, amount: s.amount })),
    paymentStats: paymentStats.map((s) => ({ status: s._id, count: s.count, amount: s.amount })),
  });
});

// CSV export of Purchase Orders for authorized roles
router.get('/export/purchase-orders', auth, requireTenant, requireRole('finance_manager', 'company_admin', 'procurement_officer'), async (req, res) => {
  const pos = await PurchaseOrder.find({ company: req.user.companyId })
    .populate('vendor', 'name')
    .populate('requisition', 'requisitionNumber title department')
    .sort({ createdAt: -1 });

  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    ['PO Number', 'Requisition', 'Department', 'Vendor', 'Currency', 'Subtotal', 'Tax', 'Total', 'Status', 'Created Date'].join(','),
    ...pos.map((p) =>
      [
        esc(p.poNumber),
        esc(p.requisition?.requisitionNumber || p.requisition?.title || ''),
        esc(p.requisition?.department || ''),
        esc(p.vendor?.name || ''),
        esc(p.currency || 'PKR'),
        p.subtotal || 0,
        p.taxTotal || 0,
        p.total || 0,
        esc(p.status),
        esc(new Date(p.createdAt).toISOString().slice(0, 10)),
      ].join(',')
    ),
  ];

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="ledger-procurex-purchase-orders.csv"');
  res.send(lines.join('\n'));
});

module.exports = router;
