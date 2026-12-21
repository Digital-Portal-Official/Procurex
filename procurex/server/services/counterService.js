const { Counter } = require('../models');

async function nextSequence(companyId, key, prefix, pad = 4) {
  const id = `${String(companyId)}:${key}`;
  const doc = await Counter.findByIdAndUpdate(
    id,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return `${prefix}-${String(doc.seq).padStart(pad, '0')}`;
}

module.exports = { nextSequence };
