const mongoose = require('mongoose');

function validateObjectId(paramName = 'id') {
  return (req, res, next) => {
    const val = req.params[paramName];
    if (!val || !mongoose.Types.ObjectId.isValid(val)) {
      return res.status(400).json({ message: `Invalid ${paramName}` });
    }
    next();
  };
}

function isValidId(value) {
  return Boolean(value && mongoose.Types.ObjectId.isValid(String(value)));
}

module.exports = { validateObjectId, isValidId };
