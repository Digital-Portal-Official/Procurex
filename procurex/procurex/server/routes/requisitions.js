const express = require('express');
const { Requisition, Product } = require('../models');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { buildApprovalChain, requiredLevels } = require('../services/approvalService');
const { emit } = require('../realtime');

const router = express.Router();

const lineTotal = (items) => items.reduce((sum, i) => sum + i.qty * i.unitPrice, 0);

// Requesters see their own requisitions; approvers and finance see all
router.get('/', auth, async (req, res) => {
  const filter = req.user.role === 'requester' ? { requester: req.user.id } : {};
  const list = await Requisition.find(filter)
    .populate('requester', 'name')
    .sort({ createdAt: -1 });
  res.json(list);
});

// Approval queue: pending requisitions waiting on the current user's role
router.get('/queue', auth, requireRole('approver', 'finance'), async (req, res) => {
  const pending = await Requisition.find({ status: 'pending' })
    .populate('requester', 'name')
    .sort({ createdAt: 1 });

  res.json(
    pending.filter((r) => {
      const step = r.approvals.find((a) => a.level === r.currentLevel);
      return step && step.role === req.user.role;
    })
  );
});

router.get('/:id', auth, async (req, res) => {
  const r = await Requisition.findById(req.params.id).populate('requester', 'name');
  if (!r) return res.status(404).json({ message: 'Requisition not found' });
  res.json(r);
});

// Body: { title, department?, items: [{ productId, qty }] }
// Price server catalog se aati hai, client se nahi.
router.post('/', auth, requireRole('requester'), async (req, res) => {
  const { title, department, items } = req.body;

  if (!title || !String(title).trim()) {
    return res.status(400).json({ message: 'Title zaroori hai' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'List khali hai. Kam se kam ek item add karein.' });
  }

  const ids = items.map((i) => String(i.productId));
  if (new Set(ids).size !== ids.length) {
    return res.status(400).json({
      message: 'Ek product do baar add ho gaya hai. Quantity ek hi line mein badlein.',
    });
  }

  const products = await Product.find({ _id: { $in: ids }, active: true });
  const byId = new Map(products.map((p) => [String(p._id), p]));

  const cleanItems = [];
  for (const i of items) {
    const p = byId.get(String(i.productId));
    if (!p) {
      return res.status(400).json({
        message: 'Ek product catalog mein nahi mila ya band ho chuka hai. Page refresh karein.',
      });
    }
    const qty = Number(i.qty);
    if (!Number.isInteger(qty) || qty < 1) {
      return res.status(400).json({ message: `${p.name} ki quantity 1 ya zyada honi chahiye` });
    }
    cleanItems.push({
      product: p._id,
      category: p.category,
      item: p.name,
      unit: p.unit,
      qty,
      unitPrice: p.price,
    });
  }

  const total = lineTotal(cleanItems);

  const r = await Requisition.create({
    title: String(title).trim(),
    department: (department || '').trim(),
    items: cleanItems,
    total,
    requester: req.user.id,
    approvals: buildApprovalChain(total),
  });

  emit('requisition:created', { title: r.title, status: r.status, total: r.total });
  res.status(201).json(r);
});

// Body: { decision: 'approve' | 'reject', comment? }
router.post('/:id/decision', auth, requireRole('approver', 'finance'), async (req, res) => {
  const { decision, comment } = req.body;
  if (!['approve', 'reject'].includes(decision)) {
    return res.status(400).json({ message: 'decision must be approve or reject' });
  }

  const r = await Requisition.findById(req.params.id);
  if (!r) return res.status(404).json({ message: 'Requisition not found' });
  if (r.status !== 'pending') return res.status(400).json({ message: 'Requisition is not pending' });
  if (String(r.requester) === req.user.id) {
    return res.status(403).json({ message: 'You cannot approve your own requisition' });
  }

  const step = r.approvals.find((a) => a.level === r.currentLevel);
  if (!step || step.role !== req.user.role) {
    return res.status(403).json({ message: 'This is not your approval step' });
  }

  step.approver = req.user.id;
  step.comment = comment || '';
  step.at = new Date();

  if (decision === 'reject') {
    step.status = 'rejected';
    r.status = 'rejected';
  } else {
    step.status = 'approved';
    if (r.currentLevel >= requiredLevels(r.total)) {
      r.status = 'approved';
    } else {
      r.currentLevel += 1;
    }
  }

  await r.save();

  emit('requisition:updated', { title: r.title, status: r.status });
  res.json(r);
});

module.exports = router;