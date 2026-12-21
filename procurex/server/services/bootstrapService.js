const bcrypt = require('bcryptjs');
const { SubscriptionPlan, PlatformSettings, User } = require('../models');
const { DEFAULT_PLANS } = require('../constants');

async function ensurePlatformDefaults() {
  for (const plan of DEFAULT_PLANS) {
    await SubscriptionPlan.findOneAndUpdate(
      { code: plan.code },
      { $setOnInsert: plan },
      { upsert: true, new: true }
    );
  }

  await PlatformSettings.findByIdAndUpdate(
    'global',
    { $setOnInsert: { _id: 'global', platformName: 'Ledger ProcureX' } },
    { upsert: true }
  );

  // Optional env-driven Super Admin bootstrap (never hardcoded credentials)
  const email = (process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD || '';
  const name = (process.env.SUPER_ADMIN_NAME || 'Platform Super Admin').trim();
  if (email && password.length >= 8) {
    const existing = await User.findOne({ isPlatformAdmin: true, email });
    if (!existing) {
      await User.create({
        name,
        email,
        passwordHash: await bcrypt.hash(password, 12),
        role: 'super_admin',
        isPlatformAdmin: true,
        company: null,
        active: true,
      });
      console.log(`Super Admin initialized for ${email}`);
    }
  }
}

module.exports = { ensurePlatformDefaults };
