const express = require('express');
const bcrypt = require('bcryptjs');
const { User } = require('../models');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

const router = express.Router();
const ROLES = ['requester', 'approver', 'finance'];
const manager = [auth, requireRole('approver')];

// List all employees (no password hashes)
router.get('/', ...manager, async (req, res) => {
  const users = await User.find().select('-passwordHash').sort({ createdAt: 1 });
  res.json(users);
});

// Add a new employee
router.post('/', ...manager, async (req, res) => {
  const name = (req.body.name || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const password = req.body.password || '';
  const role = req.body.role;

  if (!name || !email) return res.status(400).json({ message: 'Name and email are required' });
  if (!ROLES.includes(role)) return res.status(400).json({ message: 'Invalid role' });
  if (password.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters' });
  }
  if (await User.exists({ email })) {
    return res.status(409).json({ message: 'This email is already registered' });
  }

  const user = await User.create({
    name,
    email,
    role,
    passwordHash: await bcrypt.hash(password, 10),
  });

  res.status(201).json({ _id: user._id, name, email, role, active: user.active });
});

// Update name, role or password (password optional)
router.patch('/:id', ...manager, async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: 'Employee not found' });

  const { name, role, password } = req.body;

  if (name !== undefined) {
    if (!name.trim()) return res.status(400).json({ message: 'Name cannot be empty' });
    user.name = name.trim();
  }

  if (role !== undefined) {
    if (!ROLES.includes(role)) return res.status(400).json({ message: 'Invalid role' });
    if (String(user._id) === req.user.id && role !== 'approver') {
      return res.status(400).json({ message: 'You cannot change your own role' });
    }
    user.role = role;
  }

  if (password) {
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }
    user.passwordHash = await bcrypt.hash(password, 10);
  }

  await user.save();
  res.json({ _id: user._id, name: user.name, email: user.email, role: user.role, active: user.active });
});

// Activate or deactivate. Body: { active: true | false }
router.patch('/:id/status', ...manager, async (req, res) => {
  const { active } = req.body;
  if (typeof active !== 'boolean') return res.status(400).json({ message: 'active must be true or false' });
  if (String(req.params.id) === req.user.id) {
    return res.status(400).json({ message: 'You cannot deactivate your own account' });
  }

  const user = await User.findByIdAndUpdate(req.params.id, { active }, { new: true }).select('-passwordHash');
  if (!user) return res.status(404).json({ message: 'Employee not found' });
  res.json(user);
});

module.exports = router;