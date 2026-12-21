const express = require('express');
const crypto = require('crypto');
const { Requisition, Product, Department } = require('../models');
const auth = require('../middleware/auth');
const { requireTenant } = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { validateObjectId, isValidId } = require('../middleware/validateObjectId');
const { hasAnyRole } = require('../constants');
const { buildApprovalChainForCompany } = require('../services/approvalService');
const { nextSequence } = require('../services/counterService');
const { logAudit } = require('../services/auditService');
const { notifyRoles, notifyUsers } = require('../services/notificationService');
const { emitToCompany } = require('../realtime');

const router = express.Router();
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function computeTotals(items) {
  let subtotal = 0;
  let taxTotal = 0;
  for (const i of items) {
    const line = Number(i.qty) * Number(i.unitPrice);
    subtotal += line;
    taxTotal += (line * Number(i.taxRate || 0)) / 100;
  }
  subtotal = round2(subtotal);
  taxTotal = round2(taxTotal);
  return { subtotal, taxTotal, total: round2(subtotal + taxTotal) };
}

function canViewAllRequisitions(user) {
  return hasAnyRole(user, ['company_admin', 'approver', 'procurement_officer', 'finance_manager']);
}

router.get('/', auth, requireTenant, async (req, res) => {
  const filter = { company: req.user.companyId };
  if (!canViewAllRequisitions(req.user)) {
    filter.requester = req.user.id;
  }
  if (req.query.status && ['draft', 'pending', 'approved', 'rejected', 'ordered', 'cancelled'].includes(req.query.status)) {
    filter.status = req.query.status;
  }
  if (req.query.search) {
    const rx = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: rx }, { requisitionNumber: rx }, { department: rx }];
  }

  const list = await Requisition.find(filter)
    .populate('requester', 'name email')
    .populate('departmentRef', 'name code')
    .sort({ createdAt: -1 });
  res.json(list);
});

// Approval queue: pending requisitions matching any of the current user's roles
router.get('/queue', auth, requireTenant, requireRole('approver', 'finance_manager', 'company_admin'), async (req, res) => {
  const pending = await Requisition.find({ company: req.user.companyId, status: 'pending' })
    .populate('requester', 'name email')
    .populate('departmentRef', 'name code')
    .sort({ createdAt: 1 });

  const userRoles = new Set(req.user.roles || [req.user.role]);
  const assigned = pending.filter((r) => {
    if (String(r.requester?._id || r.requester) === req.user.id) return false;
    const step = r.approvals.find((a) => a.level === r.currentLevel && a.status === 'pending');
    if (!step) return false;
    const stepRole = step.role === 'finance' ? 'finance_manager' : step.role;
    return userRoles.has(stepRole) || userRoles.has('company_admin');
  });

  res.json(assigned);
});

// Approval history (items the user approved/rejected or all for admin)
router.get('/history', auth, requireTenant, requireRole('approver', 'finance_manager', 'company_admin'), async (req, res) => {
  const filter = { company: req.user.companyId, 'approvalHistory.0': { $exists: true } };
  if (!hasAnyRole(req.user, ['company_admin'])) {
    filter['approvalHistory.actor'] = req.user.id;
  }
  const list = await Requisition.find(filter)
    .populate('requester', 'name email')
    .sort({ updatedAt: -1 })
    .limit(100);
  res.json(list);
});

router.get('/:id', auth, requireTenant, validateObjectId('id'), async (req, res) => {
  const r = await Requisition.findOne({ _id: req.params.id, company: req.user.companyId })
    .populate('requester', 'name email')
    .populate('departmentRef', 'name code');
  if (!r) return res.status(404).json({ message: 'Requisition not found' });

  if (!canViewAllRequisitions(req.user) && String(r.requester?._id || r.requester) !== req.user.id) {
    return res.status(403).json({ message: 'You cannot view this requisition' });
  }
  res.json(r);
});

// Create requisition (server computes prices from catalog!)
router.post('/', auth, requireTenant, requireRole('requester', 'company_admin'), async (req, res) => {
  const title = String(req.body.title || '').trim();
  const justification = String(req.body.justification || '').trim();
  const priority = ['low', 'medium', 'high', 'urgent'].includes(req.body.priority) ? req.body.priority : 'medium';
  const requiredDate = req.body.requiredDate ? new Date(req.body.requiredDate) : null;
  const items = req.body.items;
  const attachments = Array.isArray(req.body.attachments) ? req.body.attachments.filter((a) => a?.name && a?.url) : [];

  if (!title) return res.status(400).json({ message: 'Requisition title is required' });
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'At least one item is required' });
  }

  let departmentRef = null;
  let departmentName = String(req.body.department || '').trim();
  if (req.body.departmentId) {
    if (!isValidId(req.body.departmentId)) return res.status(400).json({ message: 'Invalid department ID' });
    const dept = await Department.findOne({ _id: req.body.departmentId, company: req.user.companyId });
    if (!dept) return res.status(400).json({ message: 'Department not found' });
    departmentRef = dept._id;
    departmentName = dept.name;
  }

  const ids = items.map((i) => String(i.productId || ''));
  if (ids.some((id) => !isValidId(id))) {
    return res.status(400).json({ message: 'Invalid product selected' });
  }
  if (new Set(ids).size !== ids.length) {
    return res.status(400).json({ message: 'Duplicate product detected. Combine quantities on a single line.' });
  }

  const products = await Product.find({ _id: { $in: ids }, company: req.user.companyId, active: true });
  const byId = new Map(products.map((p) => [String(p._id), p]));

  const cleanItems = [];
  for (const i of items) {
    const p = byId.get(String(i.productId));
    if (!p) {
      return res.status(400).json({ message: 'One or more products are unavailable or inactive. Refresh and try again.' });
    }
    const qty = Number(i.qty);
    if (!Number.isFinite(qty) || qty < 1 || !Number.isInteger(qty)) {
      return res.status(400).json({ message: `Quantity for "${p.name}" must be a whole number of at least 1` });
    }
    cleanItems.push({
      lineId: crypto.randomUUID(),
      product: p._id,
      category: p.category,
      item: p.name,
      description: String(i.description || p.description || '').trim(),
      unit: p.unit,
      qty,
      unitPrice: p.price,
      taxRate: p.taxRate || 0,
      customFields: i.customFields && typeof i.customFields === 'object' ? i.customFields : {},
    });
  }

  const { subtotal, taxTotal, total } = computeTotals(cleanItems);
  const approvals = await buildApprovalChainForCompany(req.user.companyId, total);
  const requisitionNumber = await nextSequence(req.user.companyId, 'requisition', 'PR');

  const r = await Requisition.create({
    requisitionNumber,
    title,
    departmentRef,
    department: departmentName,
    justification,
    priority,
    requiredDate: requiredDate && !Number.isNaN(requiredDate.getTime()) ? requiredDate : null,
    items: cleanItems,
    subtotal,
    taxTotal,
    total,
    currency: req.company?.currency || 'PKR',
    requester: req.user.id,
    company: req.user.companyId,
    status: 'pending',
    currentLevel: 1,
    approvals,
    approvalHistory: [
      {
        round: 1,
        level: 0,
        role: 'requester',
        action: 'submitted',
        actor: req.user.id,
        actorName: req.user.name,
        comment: justification || 'Submitted for approval',
        at: new Date(),
      },
    ],
    attachments,
    submittedAt: new Date(),
  });

  const firstRole = approvals[0]?.role || 'approver';
  await notifyRoles({
    companyId: req.user.companyId,
    roles: [firstRole],
    excludeUserId: req.user.id,
    type: 'requisition.submitted',
    title: `Approval needed: ${requisitionNumber}`,
    message: `${req.user.name} submitted "${title}" (${req.company?.currency || 'PKR'} ${total.toLocaleString()})`,
    link: '/approvals',
    entity: 'Requisition',
    entityId: r._id,
  });

  await logAudit({
    req,
    action: 'requisition.created',
    entity: 'Requisition',
    entityId: r._id,
    entityLabel: requisitionNumber,
    summary: `Submitted requisition "${title}" totaling ${req.company?.currency || 'PKR'} ${total.toLocaleString()}`,
  });

  // Strictly tenant-scoped Socket.IO push
  emitToCompany(req.user.companyId, 'requisition:created', { id: r._id, requisitionNumber, status: r.status });
  res.status(201).json(r);
});

// Resubmit a rejected requisition
router.post('/:id/resubmit', auth, requireTenant, requireRole('requester', 'company_admin'), validateObjectId('id'), async (req, res) => {
  const r = await Requisition.findOne({ _id: req.params.id, company: req.user.companyId });
  if (!r) return res.status(404).json({ message: 'Requisition not found' });
  if (r.status !== 'rejected') return res.status(400).json({ message: 'Only rejected requisitions can be resubmitted' });
  if (String(r.requester) !== req.user.id && !hasAnyRole(req.user, ['company_admin'])) {
    return res.status(403).json({ message: 'Only the requester can resubmit this requisition' });
  }

  const justification = String(req.body.justification || r.justification || '').trim();
  const approvals = await buildApprovalChainForCompany(req.user.companyId, r.total);
  const nextRound = (r.resubmissionCount || 0) + 1;

  r.justification = justification;
  r.status = 'pending';
  r.currentLevel = 1;
  r.approvals = approvals;
  r.resubmissionCount = nextRound;
  r.submittedAt = new Date();
  r.approvalHistory.push({
    round: nextRound + 1,
    level: 0,
    role: 'requester',
    action: 'resubmitted',
    actor: req.user.id,
    actorName: req.user.name,
    comment: justification || 'Resubmitted for approval',
    at: new Date(),
  });
  await r.save();

  await notifyRoles({
    companyId: req.user.companyId,
    roles: [approvals[0]?.role || 'approver'],
    excludeUserId: req.user.id,
    type: 'requisition.resubmitted',
    title: `Resubmitted: ${r.requisitionNumber || r.title}`,
    message: `${req.user.name} resubmitted "${r.title}"`,
    link: '/approvals',
    entity: 'Requisition',
    entityId: r._id,
  });

  await logAudit({
    req,
    action: 'requisition.resubmitted',
    entity: 'Requisition',
    entityId: r._id,
    entityLabel: r.requisitionNumber || r.title,
    summary: `Resubmitted requisition "${r.title}" (round ${nextRound + 1})`,
  });

  emitToCompany(req.user.companyId, 'requisition:updated', { id: r._id, status: r.status });
  res.json(r);
});

// Approve / Reject / Escalate (with atomic optimistic version check against races!)
router.post('/:id/decision', auth, requireTenant, requireRole('approver', 'finance_manager', 'company_admin'), validateObjectId('id'), async (req, res) => {
  const decision = req.body.decision;
  const comment = String(req.body.comment || '').trim();
  if (!['approve', 'reject', 'escalate'].includes(decision)) {
    return res.status(400).json({ message: 'Decision must be approve, reject, or escalate' });
  }
  if (decision === 'reject' && !comment) {
    return res.status(400).json({ message: 'A comment explaining the rejection reason is required' });
  }

  const r = await Requisition.findOne({ _id: req.params.id, company: req.user.companyId });
  if (!r) return res.status(404).json({ message: 'Requisition not found' });
  if (r.status !== 'pending') return res.status(400).json({ message: 'Requisition is no longer pending' });
  if (String(r.requester) === req.user.id) {
    return res.status(403).json({ message: 'Self-approval is not permitted' });
  }

  const stepIndex = r.approvals.findIndex((a) => a.level === r.currentLevel);
  const step = stepIndex >= 0 ? r.approvals[stepIndex] : null;
  if (!step || step.status !== 'pending') {
    return res.status(409).json({ message: 'This approval step has already been processed' });
  }

  const stepRole = step.role === 'finance' ? 'finance_manager' : step.role;
  const userRoles = new Set(req.user.roles || [req.user.role]);
  if (!userRoles.has(stepRole) && !userRoles.has('company_admin')) {
    return res.status(403).json({ message: 'This approval step is not assigned to your role' });
  }

  const expectedLevel = r.currentLevel;
  const round = (r.resubmissionCount || 0) + 1;
  const now = new Date();
  const nextApprovals = r.approvals.map((a) => (typeof a.toObject === 'function' ? a.toObject() : { ...a }));

  let nextStatus = r.status;
  let nextLevel = r.currentLevel;

  if (decision === 'reject') {
    nextApprovals[stepIndex] = { ...nextApprovals[stepIndex], status: 'rejected', approver: req.user.id, approverName: req.user.name, comment, at: now };
    nextStatus = 'rejected';
  } else if (decision === 'escalate') {
    nextApprovals[stepIndex] = { ...nextApprovals[stepIndex], status: 'escalated', approver: req.user.id, approverName: req.user.name, comment: comment || 'Escalated to senior review', at: now };
    const newLevelNum = nextApprovals.length + 1;
    nextApprovals.push({
      level: newLevelNum,
      label: 'Escalated Senior Approval',
      role: 'company_admin',
      status: 'pending',
    });
    nextLevel = expectedLevel + 1;
  } else {
    nextApprovals[stepIndex] = { ...nextApprovals[stepIndex], status: 'approved', approver: req.user.id, approverName: req.user.name, comment, at: now };
    if (expectedLevel >= nextApprovals.length) {
      nextStatus = 'approved';
    } else {
      nextLevel = expectedLevel + 1;
    }
  }

  const historyEntry = {
    round,
    level: expectedLevel,
    role: stepRole,
    action: decision === 'approve' ? 'approved' : decision === 'reject' ? 'rejected' : 'escalated',
    actor: req.user.id,
    actorName: req.user.name,
    comment,
    at: now,
  };

  // Atomic conditional update prevents double-approval race conditions
  const updated = await Requisition.findOneAndUpdate(
    { _id: r._id, company: req.user.companyId, status: 'pending', currentLevel: expectedLevel },
    {
      $set: { approvals: nextApprovals, status: nextStatus, currentLevel: nextLevel },
      $push: { approvalHistory: historyEntry },
    },
    { new: true }
  );

  if (!updated) {
    return res.status(409).json({ message: 'Requisition was updated concurrently by another approver. Please refresh.' });
  }

  // Send targeted notifications
  if (nextStatus === 'rejected') {
    await notifyUsers({
      companyId: req.user.companyId,
      userIds: [r.requester],
      type: 'requisition.rejected',
      title: `Rejected: ${r.requisitionNumber || r.title}`,
      message: `${req.user.name} rejected "${r.title}": ${comment}`,
      link: '/requisitions',
      entity: 'Requisition',
      entityId: r._id,
    });
  } else if (nextStatus === 'approved') {
    await notifyUsers({
      companyId: req.user.companyId,
      userIds: [r.requester],
      type: 'requisition.approved',
      title: `Approved: ${r.requisitionNumber || r.title}`,
      message: `Your requisition "${r.title}" has been fully approved.`,
      link: '/requisitions',
      entity: 'Requisition',
      entityId: r._id,
    });
    await notifyRoles({
      companyId: req.user.companyId,
      roles: ['procurement_officer'],
      type: 'requisition.ready_for_po',
      title: `Ready for sourcing: ${r.requisitionNumber || r.title}`,
      message: `"${r.title}" is approved and ready for quotations / PO creation.`,
      link: '/quotations',
      entity: 'Requisition',
      entityId: r._id,
    });
  } else {
    const upcomingRole = nextApprovals.find((a) => a.level === nextLevel)?.role || 'company_admin';
    await notifyRoles({
      companyId: req.user.companyId,
      roles: [upcomingRole],
      excludeUserId: req.user.id,
      type: 'approval.pending',
      title: `Approval needed: ${r.requisitionNumber || r.title}`,
      message: decision === 'escalate'
        ? `${req.user.name} escalated "${r.title}" for senior approval.`
        : `Level ${expectedLevel} approved. Waiting for level ${nextLevel} review.`,
      link: '/approvals',
      entity: 'Requisition',
      entityId: r._id,
    });
  }

  await logAudit({
    req,
    action: `requisition.${historyEntry.action}`,
    entity: 'Requisition',
    entityId: r._id,
    entityLabel: r.requisitionNumber || r.title,
    summary: `${req.user.name} ${historyEntry.action} level ${expectedLevel} of "${r.title}"`,
    changes: { status: nextStatus, currentLevel: nextLevel, comment },
  });

  emitToCompany(req.user.companyId, 'requisition:updated', { id: r._id, status: nextStatus });
  res.json(updated);
});

module.exports = router;
