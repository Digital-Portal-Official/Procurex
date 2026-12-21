const jwt = require('jsonwebtoken');
const { User } = require('../models');

module.exports = async function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Login required' });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Session expired, please login again' });
  }

  const user = await User.findById(payload.id).select('active role name');
  if (!user || !user.active) {
    return res.status(401).json({ message: 'Account is inactive' });
  }

  req.user = { id: payload.id, role: user.role, name: user.name };
  next();
};