const express = require('express');
const { Product } = require('../models');
const auth = require('../middleware/auth');
const { requireTenant } = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { validateObjectId } = require('../middleware/validateObjectId');
const { hasAnyRole } = require('../constants');
const { logAudit } = require('../services/auditService');

const router = express.Router();
const canManage = requireRole('procurement_officer', 'finance_manager', 'company_admin');

router.get('/', auth, requireTenant, async (req, res) => {
  const filter = { company: req.user.companyId };
  if (!hasAnyRole(req.user, ['procurement_officer', 'finance_manager', 'company_admin']) || req.query.activeOnly === 'true') {
    filter.active = true;
  }
  if (req.query.search) {
    const rx = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { category: rx }, { sku: rx }];
  }
  if (req.query.category) filter.category = String(req.query.category).trim();
  res.json(await Product.find(filter).sort({ category: 1, name: 1 }));
});

router.post('/', auth, requireTenant, canManage, async (req, res) => {
  const name = String(req.body.name || '').trim();
  const sku = String(req.body.sku || '').trim().toUpperCase();
  const category = String(req.body.category || '').trim();
  const description = String(req.body.description || '').trim();
  const unit = String(req.body.unit || '').trim() || 'pcs';
  const price = Number(req.body.price);
  const taxRate = Number(req.body.taxRate || 0);
  const customFields = req.body.customFields && typeof req.body.customFields === 'object' ? req.body.customFields : {};

  if (!name || !category) return res.status(400).json({ message: 'Product name and category are required' });
  if (!Number.isFinite(price) || price < 0) return res.status(400).json({ message: 'Price must be a non-negative number' });
  if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
    return res.status(400).json({ message: 'Tax rate must be between 0 and 100' });
  }
  if (await Product.exists({ company: req.user.companyId, name })) {
    return res.status(409).json({ message: 'A product with this name already exists' });
  }

  const product = await Product.create({
    company: req.user.companyId,
    name,
    sku,
    category,
    description,
    unit,
    price,
    taxRate,
    customFields,
    createdBy: req.user.id,
  });

  await logAudit({
    req,
    action: 'product.created',
    entity: 'Product',
    entityId: product._id,
    entityLabel: product.name,
    summary: `Added catalog product "${product.name}" (${product.category})`,
  });

  res.status(201).json(product);
});

router.patch('/:id', auth, requireTenant, canManage, validateObjectId('id'), async (req, res) => {
  const product = await Product.findOne({ _id: req.params.id, company: req.user.companyId });
  if (!product) return res.status(404).json({ message: 'Product not found' });

  const { name, sku, category, description, unit, price, taxRate, customFields, active } = req.body;
  if (name !== undefined) {
    const trimmed = String(name).trim();
    if (!trimmed) return res.status(400).json({ message: 'Product name cannot be empty' });
    const dup = await Product.exists({ company: req.user.companyId, name: trimmed, _id: { $ne: product._id } });
    if (dup) return res.status(409).json({ message: 'Another product already uses this name' });
    product.name = trimmed;
  }
  if (sku !== undefined) product.sku = String(sku).trim().toUpperCase();
  if (category !== undefined) product.category = String(category).trim();
  if (description !== undefined) product.description = String(description).trim();
  if (unit !== undefined) product.unit = String(unit).trim() || 'pcs';
  if (price !== undefined) {
    const n = Number(price);
    if (!Number.isFinite(n) || n < 0) return res.status(400).json({ message: 'Invalid price' });
    product.price = n;
  }
  if (taxRate !== undefined) {
    const t = Number(taxRate);
    if (!Number.isFinite(t) || t < 0 || t > 100) return res.status(400).json({ message: 'Invalid tax rate' });
    product.taxRate = t;
  }
  if (customFields && typeof customFields === 'object') product.customFields = customFields;
  if (active !== undefined) product.active = Boolean(active);

  await product.save();
  await logAudit({
    req,
    action: 'product.updated',
    entity: 'Product',
    entityId: product._id,
    entityLabel: product.name,
    summary: `Updated catalog product "${product.name}"`,
  });

  res.json(product);
});

module.exports = router;
