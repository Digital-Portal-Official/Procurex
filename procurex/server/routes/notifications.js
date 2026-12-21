const express = require('express');
const { Notification } = require('../models');
const { authAllowExpired } = require('../middleware/auth');
const { validateObjectId } = require('../middleware/validateObjectId');

const router = express.Router();

router.get('/', authAllowExpired, async (req, res) => {
  const [items, unreadCount] = await Promise.all([
    Notification.find({ recipient: req.user.id }).sort({ createdAt: -1 }).limit(50),
    Notification.countDocuments({ recipient: req.user.id, read: false }),
  ]);
  res.json({ items, unreadCount });
});

router.patch('/:id/read', authAllowExpired, validateObjectId('id'), async (req, res) => {
  const n = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipient: req.user.id },
    { $set: { read: true, readAt: new Date() } },
    { new: true }
  );
  if (!n) return res.status(404).json({ message: 'Notification not found' });
  res.json(n);
});

router.post('/read-all', authAllowExpired, async (req, res) => {
  await Notification.updateMany({ recipient: req.user.id, read: false }, { $set: { read: true, readAt: new Date() } });
  res.json({ ok: true });
});

module.exports = router;
