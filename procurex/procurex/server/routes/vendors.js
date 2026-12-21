const express = require('express');
const { Vendor } = require('../models');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

const router = express.Router();

router.get('/', auth, async (req, res) => {
  res.json(await Vendor.find().sort({ name: 1 }));
});

router.post('/', auth, requireRole('finance'), async (req, res) => {
  const { name, email, phone, address } = req.body;
  if (!name) return res.status(400).json({ message: 'Vendor name is required' });
  const vendor = await Vendor.create({ name, email, phone, address });
  res.status(201).json(vendor);
});

module.exports = router;
