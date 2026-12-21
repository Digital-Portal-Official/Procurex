const express = require('express');
const { Product } = require('../models');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

const router = express.Router();

// Finance sab products dekh sakta hai; baaqi sirf active products
router.get('/', auth, async (req, res) => {
  const filter = req.user.role === 'finance' ? {} : { active: true };
  res.json(await Product.find(filter).sort({ category: 1, name: 1 }));
});

router.post('/', auth, requireRole('finance'), async (req, res) => {
  const name = (req.body.name || '').trim();
  const category = (req.body.category || '').trim();
  const unit = (req.body.unit || '').trim() || 'pcs';
  const price = Number(req.body.price);

  if (!name || !category) return res.status(400).json({ message: 'Naam aur category zaroori hain' });
  if (!Number.isFinite(price) || price < 0) {
    return res.status(400).json({ message: 'Price sahi nahi hai' });
  }

  const product = await Product.create({ name, category, unit, price });
  res.status(201).json(product);
});

// Price, naam, category, unit ya active/inactive badal sakte hain.
// Purani requisitions par asar nahi hota, kyun ke unki price save ho chuki hai.
router.patch('/:id', auth, requireRole('finance'), async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) return res.status(404).json({ message: 'Product not found' });

  const { name, category, unit, price, active } = req.body;

  if (name !== undefined) product.name = name.trim();
  if (category !== undefined) product.category = category.trim();
  if (unit !== undefined) product.unit = unit.trim() || 'pcs';
  if (price !== undefined) {
    const n = Number(price);
    if (!Number.isFinite(n) || n < 0) return res.status(400).json({ message: 'Price sahi nahi hai' });
    product.price = n;
  }
  if (active !== undefined) product.active = Boolean(active);

  await product.save();
  res.json(product);
});

module.exports = router;